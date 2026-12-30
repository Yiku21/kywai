//! The Rust port of `src/shared/videoStall.ts`.
//!
//! Replace each `unimplemented!` with the port of the source function. Return `Err` where
//! the source throws or raises: the caller gets an error there too. After changing a
//! signature, run `rust-anything refresh` to regenerate the bindings. `rust-anything diff` checks
//! behavior against what the source recorded.

#![forbid(unsafe_code)]

use crate::js;
use serde_json::{Value, json};

// The three numbers of the default `VIDEO_STALL` (`src/shared/videoStall.ts:10`), applied when
// `limits` is `undefined`. Small exact integers, so `f64` compares them exactly.
const WARN_MIN: f64 = 12.0;
const CUT_MIN: f64 = 25.0;
const QUEUE_MAX_MIN: f64 = 120.0;
const MIN_MS: f64 = 60_000.0;

/// `Math.floor((a - b) / 60_000)` (`src/shared/videoStall.ts:35`): whole minutes between two
/// epoch-ms times. JS number division and `Math.floor` are IEEE-754 `f64` `floor`; a `NaN` operand
/// gives `NaN`, and every `>=` with `NaN` is `false`, as the source's comparisons are.
fn minutes(a: f64, b: f64) -> f64 {
    ((a - b) / MIN_MS).floor()
}

/// A JS number: the number, `null` → `0` (`x - null` is `x`), and `undefined`/absent/other → `NaN`
/// (`x - undefined` is `NaN`).
fn js_number(v: &Value) -> f64 {
    match v {
        Value::Null => 0.0,
        Value::Bool(b) => f64::from(u8::from(*b)),
        _ => js::as_number(v).unwrap_or(f64::NAN),
    }
}

/// `obj[key]` as a JS number (absent → `NaN`); the caller has handled a `null` receiver.
fn field(v: &Value, key: &str) -> f64 {
    match v.get(key) {
        Some(x) => js_number(x),
        None => f64::NAN,
    }
}

/// JS truthiness (`!s.warned`): `false`, `0`, `-0`, `NaN`, `""`, `null`/`undefined` are falsy;
/// other numbers and non-empty strings are truthy, and any array or object (even empty) is truthy.
fn js_truthy(v: &Value) -> bool {
    // The wire markers: `undefined` is falsy, a marked number by its value.
    if js::is_undefined(v) {
        return false;
    }
    if v.get("$num").is_some() {
        return js::as_number(v).is_some_and(|f| f != 0.0 && !f.is_nan());
    }
    match v {
        Value::Null => false,
        Value::Bool(b) => *b,
        Value::Number(n) => n.as_f64().is_some_and(|f| f != 0.0 && !f.is_nan()),
        Value::String(s) => !s.is_empty(),
        _ => true,
    }
}

/// A limits field; `null` throws, since a default only replaces `undefined` and the source reads
/// `.cutMin` off a `null` `limits`.
fn limit(v: &Value, key: &str) -> Result<f64, String> {
    match v {
        // recorded-literal: V8's exact TypeError when a field is read off a `null` limits.
        Value::Null => Err(format!("Cannot read properties of null (reading '{key}')")),
        _ => Ok(field(v, key)),
    }
}

/// `stallVerdict` (`src/shared/videoStall.ts:34`): whether a stalled video task is fine, needs a
/// warning, or must be cut. `s.queuedSince` is read first, so a `null` `s` throws there. While
/// queued the task is not silence until its own cap; otherwise the quiet time decides. `limits`
/// defaults to `VIDEO_STALL` only for JS `undefined` — kept as JSON `null` so reading a field off
/// it throws, as the source does when `limits` is passed `null`.
pub fn stall_verdict(s: Value, limits: Value) -> Result<String, String> {
    // `s.queuedSince !== undefined`: `null` throws; absent or `undefined` means "not queued".
    if js::is_undefined(&s) {
        // recorded-literal: V8 throws this exact message reading `queuedSince` off `undefined`.
        return Err("Cannot read properties of undefined (reading 'queuedSince')".into());
    }
    let queued = if matches!(s, Value::Null) {
        // recorded-literal: V8 throws this exact message reading `queuedSince` off `null`.
        return Err("Cannot read properties of null (reading 'queuedSince')".into());
    } else {
        match s.get("queuedSince") {
            None => None,
            Some(x) if js::is_undefined(x) => None,
            Some(x) => Some(js_number(x)),
        }
    };

    // The default replaces `undefined` only; a `null` limits stays `null` and throws on read.
    let limits = if js::is_undefined(&limits) {
        json!({ "warnMin": WARN_MIN, "cutMin": CUT_MIN, "queueMaxMin": QUEUE_MAX_MIN })
    } else {
        limits
    };

    if let Some(queued_since) = queued {
        let cap = limit(&limits, "queueMaxMin")?;
        return Ok(if minutes(field(&s, "now"), queued_since) >= cap {
            "cut".into()
        } else {
            "ok".into()
        });
    }

    let quiet = minutes(field(&s, "now"), field(&s, "lastNews"));
    if quiet >= limit(&limits, "cutMin")? {
        return Ok("cut".into());
    }
    // `!s.warned`: `warned` is falsy when absent, else its JS truthiness negated.
    let not_warned = !s.get("warned").is_some_and(js_truthy);
    Ok(if quiet >= limit(&limits, "warnMin")? && not_warned {
        "warn".into()
    } else {
        "ok".into()
    })
}

#[cfg(test)]
mod pruebas {
    use super::*;

    /// The app test's four cases (recent news fine, 12 min warns once, 25 min cuts, queue has its
    /// cap) plus the `undefined`/`null` limits split and a `null` `s`, all against the default.
    #[test]
    fn coincide_con_js() {
        let at = |quiet: f64, queued: Option<f64>, warned: bool| {
            let mut s = json!({ "now": 600_000.0, "lastNews": 600_000.0 - quiet * MIN_MS, "warned": warned });
            if let Some(q) = queued {
                s["queuedSince"] = json!(600_000.0 - q * MIN_MS);
            }
            stall_verdict(s, json!({ "$undefined": true })).unwrap()
        };
        assert_eq!(at(0.0, None, false), "ok");
        assert_eq!(at(WARN_MIN, None, false), "warn");
        assert_eq!(at(WARN_MIN + 3.0, None, true), "ok");
        assert_eq!(at(CUT_MIN, None, false), "cut");
        assert_eq!(at(40.0, Some(35.0), false), "ok");
        assert_eq!(at(40.0, Some(QUEUE_MAX_MIN), false), "cut");
        // A `null` limits reads `.cutMin` off null and throws; a `null` `s` throws on `queuedSince`.
        assert!(stall_verdict(json!({ "now": 0, "lastNews": 0 }), json!(null)).is_err());
        assert!(stall_verdict(Value::Null, json!({ "$undefined": true })).is_err());
    }
}
