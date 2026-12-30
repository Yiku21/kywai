//! The Rust port of `src/shared/whisperModel.ts`.
//!
//! Replace each `unimplemented!` with the port of the source function. Return `Err` where
//! the source throws or raises: the caller gets an error there too. After changing a
//! signature, run `rust-anything refresh` to regenerate the bindings. `rust-anything diff` checks
//! behavior against what the source recorded.

#![forbid(unsafe_code)]

use std::sync::OnceLock;

/// `WHISPER_TURBO` (`src/shared/whisperModel.ts:7`).
const WHISPER_TURBO: &str = "large-v3-turbo";
/// `WHISPER_SMALL` (`src/shared/whisperModel.ts:8`).
const WHISPER_SMALL: &str = "small";
/// `TURBO_MIN_MEMORY` (`src/shared/whisperModel.ts:10`): `12 * 1024 ** 3`, exact in `f64`.
const TURBO_MIN_MEMORY: f64 = 12.0 * 1024.0 * 1024.0 * 1024.0;

/// `VALID` (`src/shared/whisperModel.ts:12`): a case-sensitive, anchored ASCII pattern. The source
/// has no `/i` flag, so the pattern stays case-sensitive too.
fn modelo_valido() -> &'static regex::Regex {
    static VALID: OnceLock<regex::Regex> = OnceLock::new();
    VALID.get_or_init(|| {
        regex::Regex::new(
            r"^(tiny|base|small|medium|large-v[123]|large-v3-turbo|turbo|distil-large-v3)(\.en)?$",
        )
        .expect("expresión regular de whisperModel válida")
    })
}

/// The whitespace `String.prototype.trim` strips: ECMAScript's WhiteSpace and LineTerminator
/// (TAB, VT, FF, SP, U+00A0, U+FEFF, the Zs space separators U+1680, U+2000..U+200A, U+202F,
/// U+205F, U+3000, and LF, CR, U+2028, U+2029). Unlike Rust's `char::is_whitespace`, it does NOT
/// strip U+0085 (NEL), so the set is spelled out here to match the JS engine exactly.
fn es_espacio_de_js(c: char) -> bool {
    matches!(
        c,
        '\t' | '\n' | '\x0b' | '\x0c' | '\r' | ' ' | '\u{a0}' | '\u{1680}' | '\u{2000}'
            ..='\u{200a}'
                | '\u{2028}'
                | '\u{2029}'
                | '\u{202f}'
                | '\u{205f}'
                | '\u{3000}'
                | '\u{feff}'
    )
}

/// Port of `pickWhisperModel` (`src/shared/whisperModel.ts:14`).
pub fn pick_whisper_model(total_memory: f64, r#override: Option<String>) -> Result<String, String> {
    if let Some(raw) = r#override {
        let o = raw.trim_matches(es_espacio_de_js);
        if !o.is_empty() && modelo_valido().is_match(o) {
            return Ok(o.to_string());
        }
    }
    Ok(if total_memory >= TURBO_MIN_MEMORY {
        WHISPER_TURBO
    } else {
        WHISPER_SMALL
    }
    .to_string())
}

#[cfg(test)]
mod pruebas_espacios {
    use super::*;

    /// Lo que hace `" x ".trim()` en JS con FF (sí lo quita) y NEL (no lo quita).
    #[test]
    fn recorta_como_js() {
        assert_eq!(pick_whisper_model(0.0, Some("\x0ctiny\x0c".into())).unwrap(), "tiny");
        assert_eq!(pick_whisper_model(0.0, Some("\u{85}tiny".into())).unwrap(), "small");
        assert_eq!(pick_whisper_model(0.0, Some("\u{feff}tiny ".into())).unwrap(), "tiny");
    }
}
