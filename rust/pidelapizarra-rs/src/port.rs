//! The Rust port of `src/shared/pideLaPizarra.ts`.
//!
//! Replace each `unimplemented!` with the port of the source function. Return `Err` where
//! the source throws or raises: the caller gets an error there too. After changing a
//! signature, run `rust-anything refresh` to regenerate the bindings. `rust-anything diff` checks
//! behavior against what the source recorded.

#![forbid(unsafe_code)]

use std::sync::OnceLock;

/// Port of `pideLaPizarra` (`src/shared/pideLaPizarra.ts:9`).
///
/// The source is a single case-insensitive `/i` regex with `\b` word boundaries. JS `/i`
/// without the `u` flag treats `\w` as `[A-Za-z0-9_]` and never folds a non-ASCII letter onto
/// an ASCII one, so the pattern uses `(?i)(?-u)`: unicode mode off makes `\b`/`\w` ASCII-only and
/// case folding ASCII-only, matching the JS engine exactly.
pub fn pide_la_pizarra(text: Option<String>) -> Result<bool, String> {
    let texto = text.unwrap_or_default();
    Ok(patron().is_match(&texto))
}

fn patron() -> &'static regex::Regex {
    static PATRON: OnceLock<regex::Regex> = OnceLock::new();
    PATRON.get_or_init(|| {
        regex::Regex::new(r"(?i)(?-u)\bpizarras?\b|\bcolab\b|\btablero\b|\blienzo\b|\bwhiteboard\b")
            .expect("expresión regular de pideLaPizarra válida")
    })
}
