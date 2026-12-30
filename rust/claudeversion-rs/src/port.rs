//! The Rust port of `src/shared/claudeVersion.ts`.
//!
//! Replace each `unimplemented!` with the port of the source function. Return `Err` where
//! the source throws or raises: the caller gets an error there too. After changing a
//! signature, run `rust-anything refresh` to regenerate the bindings. `rust-anything diff` checks
//! behavior against what the source recorded.

#![forbid(unsafe_code)]

use std::sync::OnceLock;

/// `CLAUDE_MIN_VERSION` (`src/shared/claudeVersion.ts:5`).
const CLAUDE_MIN_VERSION: &str = "2.1.331";

/// `parseClaudeVersion` (`src/shared/claudeVersion.ts:8`): the first `\d+\.\d+\.\d+`, or `null`.
///
/// The source regex has no `u` flag, so `\d` is ASCII `[0-9]`; the pattern is written with
/// `[0-9]` to match the JS engine exactly (Rust's `\d` would also match other Unicode digits).
fn parse_claude_version_regex() -> &'static regex::Regex {
    static RE: OnceLock<regex::Regex> = OnceLock::new();
    RE.get_or_init(|| {
        regex::Regex::new(r"([0-9]+)\.([0-9]+)\.([0-9]+)")
            .expect("expresión regular de claudeVersion válida")
    })
}

/// Port of `parseClaudeVersion` (`src/shared/claudeVersion.ts:8`).
pub fn parse_claude_version(text: String) -> Result<Option<String>, String> {
    Ok(parse_claude_version_regex()
        .find(&text)
        .map(|m| m.as_str().to_string()))
}

/// Port of `olderThan` (`src/shared/claudeVersion.ts:13`).
pub fn older_than(v: Option<String>, min: Option<String>) -> Result<bool, String> {
    // `const a = v ? parseClaudeVersion(v) : null`: a falsy `v` (undefined, null or "") is not
    // an old version.
    let a = match v {
        Some(ref s) if !s.is_empty() => match parse_claude_version(s.clone())? {
            Some(a) => a,
            None => return Ok(false),
        },
        _ => return Ok(false),
    };
    // A version that does not parse is not counted as old either.
    let x = parse_version_parts(&a)?;
    let y = parse_version_parts(min.as_deref().unwrap_or(CLAUDE_MIN_VERSION))?;
    for i in 0..3 {
        if x[i] != y[i] {
            return Ok(x[i] < y[i]);
        }
    }
    Ok(false)
}

/// Splits a version string the way `a.split('.').map(Number)` does and reads the first three
/// parts as JS numbers. The input here always comes from `parseClaudeVersion`, so it is three
/// runs of digits: each parses exactly as `Number()` would.
fn parse_version_parts(v: &str) -> Result<[f64; 3], String> {
    let mut parts = v.split('.');
    let out = [
        number_js(parts.next()),
        number_js(parts.next()),
        number_js(parts.next()),
    ];
    Ok(out)
}

/// `Number(part)` for a version part: a run of digits, which `Number()` reads as an exact integer.
fn number_js(part: Option<&str>) -> f64 {
    match part {
        // `Number("") === 0` and `Number("  ") === 0`; a non-numeric part is `NaN`, exactly as JS.
        Some("") | None => 0.0,
        Some(s) => s.parse::<f64>().unwrap_or(f64::NAN),
    }
}

#[cfg(test)]
mod pruebas {
    use super::*;

    /// Lo que hace `/(\d+)\.(\d+)\.(\d+)/.exec` y `olderThan` con entradas de la prueba.
    #[test]
    fn coincide_con_js() {
        assert_eq!(
            parse_claude_version("2.1.331 (Claude Code)".into()).unwrap(),
            Some("2.1.331".into())
        );
        assert_eq!(parse_claude_version("nada".into()).unwrap(), None);
        assert_eq!(parse_claude_version("2.1".into()).unwrap(), None);
        assert!(older_than(Some("2.1.330".into()), None).unwrap());
        assert!(!older_than(Some("2.1.331".into()), None).unwrap());
        assert!(!older_than(None, None).unwrap());
        assert!(!older_than(Some("".into()), None).unwrap());
        assert!(!older_than(Some("2.1".into()), None).unwrap());
    }
}
