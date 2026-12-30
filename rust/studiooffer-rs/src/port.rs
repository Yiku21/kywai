//! The Rust port of `src/shared/studioOffer.ts`.
//!
//! Replace each `unimplemented!` with the port of the source function. Return `Err` where
//! the source throws or raises: the caller gets an error there too. After changing a
//! signature, run `rust-anything refresh` to regenerate the bindings. `rust-anything diff` checks
//! behavior against what the source recorded.

#![forbid(unsafe_code)]

use crate::{js, utf16};
use serde_json::Value;
use std::sync::OnceLock;

// The two `/i` patterns of `studioOffer.ts` (`VIDEO` at :8, `IMAGE` at :9), copied verbatim from
// the source. JS runs them without the `u` flag, and `js_pattern` turns them into a Rust regex
// that matches the same inputs:
// - `\s` becomes the JS whitespace set (Rust's Unicode `\s` adds U+0085 and drops U+FEFF);
// - `\b` becomes `(?-u:\b)`: without `u`, the JS word characters are ASCII only;
// - `k` and `s` match only their ASCII cases: JS `/i` never folds a non-ASCII character onto an
//   ASCII one, where Rust folds the Kelvin sign onto `k` and the long s onto `s`.
// Unicode mode stays on for the non-ASCII literals (`[ií]`, `animaci[oó]n`), whose case folds
// agree with JS. `[^.?!\n]{0,40}` counts UTF-16 units in JS; `js_view` makes that count line up.
const VIDEO: &str = r"^\s*/v[ií]deo\b|\b(?:haz(?:me)?|crea(?:me)?|cr[eé]ame|genera(?:me)?|monta(?:me)?|make|create|generate|faire|fais|crie|cria)\b[^.?!\n]{0,40}\b(?:un|a|an|une|um)\s+(?:v[ií]deo|vid[eé]o|clip|animaci[oó]n|animation)\b";
const IMAGE: &str = r"^\s*\/(?:imagen|image|dibujo)\b|\b(?:dib[uú]ja(?:me)?|ilustra(?:me)?|draw|dessine)\b|\b(?:haz(?:me)?|crea(?:me)?|cr[eé]ame|genera(?:me)?|make|create|generate|faire|fais|crie|cria|gere)\b[^.?!\n]{0,40}\b(?:una?|a|an|une|um|uma)\s+(?:imagen|image|imagem|foto|photo|dibujo|drawing|ilustraci[oó]n|illustration|p[oó]ster|poster|logo|wallpaper|fondo de pantalla)\b";

/// JS `\s` (WhiteSpace and LineTerminator of ECMAScript), as a Rust class.
const JS_SPACE: &str = r"[\t\n\x0B\x0C\r \x{A0}\x{1680}\x{2000}-\x{200A}\x{2028}\x{2029}\x{202F}\x{205F}\x{3000}\x{FEFF}]";

/// A JS `/i` regex source (no `u`) as a Rust pattern, per the rules above `VIDEO`. The two sources
/// have no `k` or `s` inside a character class, so a plain walk over the text is enough.
fn js_pattern(src: &str) -> String {
    let mut out = String::from("(?i)");
    let mut chars = src.chars();
    while let Some(c) = chars.next() {
        match c {
            '\\' => match chars.next() {
                Some('s') => out.push_str(JS_SPACE),
                Some('b') => out.push_str(r"(?-u:\b)"),
                Some(e) => {
                    out.push('\\');
                    out.push(e);
                }
                None => out.push('\\'),
            },
            'k' | 'K' => out.push_str("(?-i:[kK])"),
            's' | 'S' => out.push_str("(?-i:[sS])"),
            _ => out.push(c),
        }
    }
    out
}

/// The text as the JS regex sees it: one item per UTF-16 unit. A character outside the BMP is two
/// units in JS (two surrogates, each a non-word, non-space unit that `[^.?!\n]` takes), so it
/// becomes two U+E000, which the patterns treat the same way.
fn js_view(t: &str) -> String {
    let mut out = String::with_capacity(t.len());
    for c in t.chars() {
        if u32::from(c) > 0xFFFF {
            out.push('\u{E000}');
            out.push('\u{E000}');
        } else {
            out.push(c);
        }
    }
    out
}

/// `studioWant` (`src/shared/studioOffer.ts:12`): does the message ask for a video or an image?
///
/// The text is first cut to the leading 600 UTF-16 code units, as `text.slice(0, 600)` does (a
/// surrogate split at the cut becomes U+FFFD, as `utf16::slice`). `VIDEO` is tried before `IMAGE`,
/// as the source tests them in order.
pub fn studio_want(text: String) -> Result<Option<String>, String> {
    let units = utf16::units(&text);
    let t = js_view(&utf16::slice(&units, 0, 600));
    let (video, image) = studio_re();
    Ok(if video.is_match(&t) {
        Some("video".to_string())
    } else if image.is_match(&t) {
        Some("image".to_string())
    } else {
        None
    })
}

/// Both `/i` regexes of `studioOffer.ts`, compiled once and shared (compiling them per message
/// would be far slower).
fn studio_re() -> &'static (regex::Regex, regex::Regex) {
    static RE: OnceLock<(regex::Regex, regex::Regex)> = OnceLock::new();
    RE.get_or_init(|| {
        (
            regex::Regex::new(&js_pattern(VIDEO))
                .expect("expresión regular VIDEO de studioOffer válida"),
            regex::Regex::new(&js_pattern(IMAGE))
                .expect("expresión regular IMAGE de studioOffer válida"),
        )
    })
}

/// `wantedPieces` (`src/shared/studioOffer.ts:20`): the studio pieces that matter for the ask.
///
/// `advice.pieces.filter(p => p.ok).map(p => p.piece)`, then for an image only the ComfyUI piece.
/// The short-circuits are those of JS: reading `.pieces` on `null` throws, and on anything whose
/// `pieces` is not an array `undefined.filter` throws; reading `.ok` on a `null` element throws.
pub fn wanted_pieces(want: String, advice: Value) -> Result<Vec<String>, String> {
    let pieces = match advice {
        Value::Null => return Err("Cannot read properties of null (reading 'pieces')".to_string()),
        Value::Object(map) => match map.get("pieces") {
            Some(Value::Array(arr)) => arr.clone(),
            _ => return Err("Cannot read properties of undefined (reading 'filter')".to_string()),
        },
        _ => return Err("Cannot read properties of undefined (reading 'filter')".to_string()),
    };
    let mut fits: Vec<String> = Vec::with_capacity(pieces.len());
    for p in pieces {
        if piece_ok(&p)? {
            fits.push(piece_name(&p));
        }
    }
    if want == "video" {
        Ok(fits)
    } else {
        Ok(fits.into_iter().filter(|p| p == "comfyui").collect())
    }
}

/// `p.ok` for an element of `advice.pieces`: throws on a `null` element (reading `.ok`), reads the
/// property otherwise, and keeps only truthy values (a primitive element has no `ok`, so it is
/// dropped, exactly as `undefined` is falsy).
fn piece_ok(p: &Value) -> Result<bool, String> {
    match p {
        Value::Null => Err("Cannot read properties of null (reading 'ok')".to_string()),
        Value::Object(map) => Ok(js_truthy(map.get("ok").unwrap_or(&Value::Null))),
        _ => Ok(false),
    }
}

/// `p.piece` for a kept element. The pieces are a closed enum, so it is always a string; a number
/// is printed as JS `String(n)` would, and anything else (which never occurs) as an empty string.
fn piece_name(p: &Value) -> String {
    match p.get("piece") {
        Some(Value::String(s)) => s.clone(),
        Some(Value::Number(n)) => js::number_to_string(n.as_f64().unwrap_or(f64::NAN)),
        _ => String::new(),
    }
}

/// JS truthiness (`if (x)`): `false`, `0`, `-0`, `NaN`, `""`, `null` and `undefined` are falsy;
/// every other number, a non-empty string, and any object or array are truthy.
fn js_truthy(v: &Value) -> bool {
    match v {
        Value::Null | Value::Bool(false) => false,
        Value::Number(n) => n.as_f64().is_some_and(|f| f != 0.0 && !f.is_nan()),
        Value::String(s) => !s.is_empty(),
        _ => true,
    }
}

#[cfg(test)]
mod pruebas {
    use super::*;

    /// Casos de la prueba de la app: vídeos, imágenes, un no-ASCII que no debe saltar y las piezas.
    #[test]
    fn coincide_con_js() {
        for t in ["/video", "hazme un vídeo", "Make a video"] {
            assert_eq!(studio_want(t.into()).unwrap(), Some("video".into()));
        }
        for t in ["dibújame un dragón", "generate an image"] {
            assert_eq!(studio_want(t.into()).unwrap(), Some("image".into()));
        }
        for t in ["revisa imagen", "arregla el bug", "straße"] {
            assert_eq!(studio_want(t.into()).unwrap(), None);
        }
        let big = serde_json::json!({"pieces":[{"piece":"base","ok":true},{"piece":"comfyui","ok":true},{"piece":"wan","ok":true}]});
        assert_eq!(
            wanted_pieces("image".into(), big.clone()).unwrap(),
            vec!["comfyui".to_string()]
        );
        assert_eq!(wanted_pieces("video".into(), big).unwrap().len(), 3);
    }

    /// Las diferencias de JS sin `u` que el modo unicode de Rust no tiene (\b ASCII, \s de JS,
    /// /i sin plegar K ni ſ, y {0,40} contado en unidades UTF-16), comprobadas en Node.
    #[test]
    fn semantica_de_js() {
        let casos: [(&str, Option<&str>); 10] = [
            ("/vídeoé", Some("video")),
            ("émake a video", Some("video")),
            ("ma\u{212A}e a video", None),
            ("dibuja", Some("image")),
            ("ilu\u{17F}tra", None),
            ("de\u{17F}\u{17F}ine", None),
            ("\u{FEFF}/video", Some("video")),
            ("\u{85}/video", None),
            (
                "make 😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀 a video",
                None,
            ),
            (
                "make 1234567890123456789012345678901234 a video",
                Some("video"),
            ),
        ];
        for (t, esperado) in casos {
            assert_eq!(studio_want(t.into()).unwrap().as_deref(), esperado, "{t:?}");
        }
    }
}
