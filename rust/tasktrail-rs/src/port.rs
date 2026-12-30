//! The Rust port of `src/shared/taskTrail.ts`.
//!
//! Replace each `unimplemented!` with the port of the source function. Return `Err` where
//! the source throws or raises: the caller gets an error there too. After changing a
//! signature, run `rust-anything refresh` to regenerate the bindings. `rust-anything diff` checks
//! behavior against what the source recorded.

#![forbid(unsafe_code)]

use serde_json::Value;

/// How many files the trail keeps, most recent first (`const TRAIL_MAX = 8`).
const TRAIL_MAX: usize = 8;

/// A JS number as JSON, as `wire.rs`'s `float_value` does it: finite as a number, and
/// `NaN`/`±Infinity`/`-0` as a one-key `{"$num": ...}` marker. `n` and `at` are `number` fields,
/// so `value_float` reads these back to the same `f64` the wire carries — a plain `serde_json`
/// number would turn `Infinity` into `null`.
fn number_value(x: f64) -> Value {
    let marker = if x.is_nan() {
        Some("NaN")
    } else if x.is_infinite() {
        Some(if x > 0.0 { "Infinity" } else { "-Infinity" })
    } else if x == 0.0 && x.is_sign_negative() {
        Some("-0")
    } else {
        None
    };
    match marker {
        Some(m) => serde_json::json!({ "$num": m }),
        None => serde_json::json!(x),
    }
}

/// Port of `bumpTrail` (`src/shared/taskTrail.ts:18`).
///
/// `(trail ?? [])` is `base`. The source runs `.filter((f) => f.path !== path)` then
/// `.find((f) => f.path === path)`; both read `f.path` for every element, so a `null` element
/// throws (in order, the first one). `strict !==`/`===` against the string argument is true only
/// when the element's `path` is a string with the same bytes. One pass reproduces both: the
/// filter keeps the survivors in order, the first match is `before`.
pub fn bump_trail(
    trail: Option<Vec<serde_json::Value>>,
    path: String,
    now: f64,
) -> Result<Vec<serde_json::Value>, String> {
    let base: &[Value] = trail.as_deref().unwrap_or(&[]);
    let mut rest: Vec<Value> = Vec::new();
    let mut before: Option<&Value> = None;
    for f in base {
        if f.is_null() {
            return Err("Cannot read properties of null (reading 'path')".into());
        }
        let matched = matches!(f.get("path"), Some(Value::String(s)) if *s == path);
        if matched {
            if before.is_none() {
                before = Some(f);
            }
        } else {
            rest.push(f.clone());
        }
    }
    // `before?.n ?? 0`: `n` is a number in a well-formed trail; absent/null/other is 0.
    let before_n = before
        .and_then(|f| f.get("n").and_then(Value::as_f64))
        .unwrap_or(0.0);
    // `[{ path, n: (before?.n ?? 0) + 1, at: now }, ...rest].slice(0, TRAIL_MAX)`.
    let mut out = Vec::with_capacity(rest.len() + 1);
    out.push(serde_json::json!({
        "path": path,
        "n": number_value(before_n + 1.0),
        "at": number_value(now),
    }));
    out.extend(rest);
    out.truncate(TRAIL_MAX);
    Ok(out)
}

#[cfg(test)]
mod pruebas {
    use super::*;

    /// Lo que hace `bumpTrail` con entradas de la prueba.
    #[test]
    fn coincide_con_js() {
        let mut t = bump_trail(None, "src/a.ts".into(), 1000.0).unwrap();
        t = bump_trail(Some(t), "src/b.ts".into(), 2000.0).unwrap();
        t = bump_trail(Some(t), "src/a.ts".into(), 3000.0).unwrap();
        let esperado: Vec<Value> = vec![
            serde_json::json!({ "path": "src/a.ts", "n": number_value(2.0), "at": number_value(3000.0) }),
            serde_json::json!({ "path": "src/b.ts", "n": number_value(1.0), "at": number_value(2000.0) }),
        ];
        assert_eq!(t, esperado);

        let primero = bump_trail(None, "f0".into(), 0.0).unwrap();
        let mut t = primero.clone();
        for i in 1..(TRAIL_MAX + 3) {
            t = bump_trail(Some(t), format!("f{i}"), i as f64).unwrap();
        }
        assert_eq!(t.len(), TRAIL_MAX);
        assert_eq!(t[0]["path"], serde_json::json!("f10"));
        assert!(!t.iter().any(|f| f["path"] == serde_json::json!("f0")));
        let primero_esperado: Vec<Value> = vec![
            serde_json::json!({ "path": "f0", "n": number_value(1.0), "at": number_value(0.0) }),
        ];
        assert_eq!(primero, primero_esperado);
    }
}
