//! The Rust port of `src/shared/assumption.ts`.
//!
//! Replace each `unimplemented!` with the port of the source function. Return `Err` where
//! the source throws or raises: the caller gets an error there too. After changing a
//! signature, run `rust-anything refresh` to regenerate the bindings. `rust-anything diff` checks
//! behavior against what the source recorded.

#![forbid(unsafe_code)]

use crate::utf16;
use regex::Regex;
use std::sync::OnceLock;

// The `/gim` `LINE` pattern of `assumption.ts` (:7), run without the `u` flag. Rust's regex differs
// from JS here in four ways, all handled below:
// - JS `m` anchors `^`/`$` at every line terminator (`\n`, `\r`, U+2028, U+2029); Rust `(?m)` only at
//   `\n`. Nothing in the pattern can cross a terminator (`[ \t]`, literals, `\S`, `.`), so a `gm`
//   match is exactly a whole line that matches: `LINE` runs anchored on each line (`js_lines`).
// - `\S` is not the Unicode set but the complement of JS `\s` (Rust adds U+0085, drops U+FEFF).
// - `/i` never folds a non-ASCII character onto an ASCII one in JS; Rust folds the long s (U+017F)
//   onto `s`, so every `s` of the words matches only `s`/`S`.
// - The accented and non-Latin literals keep Unicode mode on; their case folds agree with JS.
const LINE: &str = "^[ \t]*(?:[-*•>][ \t]+)?(?:\\*\\*|__)?[ \t]*(?:(?-i:[sS])upu(?-i:[sS])e|he (?-i:[sS])upue(?-i:[sS])to|i a(?-i:[sS])(?-i:[sS])umed|a(?-i:[sS])(?-i:[sS])umed|a(?-i:[sS])(?-i:[sS])umption(?-i:[sS])?|(?-i:[sS])upu(?-i:[sS])|pre(?-i:[sS])umi|j['’]ai (?-i:[sS])uppo(?-i:[sS])é|hypothè(?-i:[sS])e(?-i:[sS])?|我假设|假设|मैंने माना|मान लिया)[ \t]*(?:\\*\\*|__)?[ \t]*[:：][ \t]*(?:\\*\\*|__)?[ \t]*([^\t\n\x0B\x0C\r \u{A0}\u{1680}\u{2000}-\u{200A}\u{2028}\u{2029}\u{202F}\u{205F}\u{3000}\u{FEFF}](?s:.)*)$";

// `/(?:\*\*|__)\s*$/` of `assumption.ts` (:16): a trailing closing `**`/`__` plus trailing JS spaces.
const TRAILING: &str = "(?:\\*\\*|__)[\t\n\x0B\x0C\r \u{A0}\u{1680}\u{2000}-\u{200A}\u{2028}\u{2029}\u{202F}\u{205F}\u{3000}\u{FEFF}]*$";

// `/^(nada|ninguno|ninguna|nothing|none|n\/a)\.?$/i` of `assumption.ts` (:17): a one-word
// "nothing" to drop (no `s` or `k` in the words, so `(?i)` folds as JS does). The value is trimmed
// and comes from one line, so `$` (no `m`) is its end.
const NADA: &str = r"(?i)^(?:nada|ninguno|ninguna|nothing|none|n/a)\.?$";

// `/\n{3,}/g` of `assumption.ts` (:26): every run of three or more newlines, collapsed to two.
const BLANKS: &str = r"\n{3,}";

const MAX: usize = 400;

/// The four regexes of `assumption.ts`, compiled once and shared.
struct Re {
    line: Regex,
    trailing: Regex,
    nada: Regex,
    blanks: Regex,
}

fn re() -> &'static Re {
    static RE: OnceLock<Re> = OnceLock::new();
    RE.get_or_init(|| Re {
        line: Regex::new(&format!("(?i){LINE}"))
            .expect("expresión regular LINE de assumption.ts válida"),
        trailing: Regex::new(TRAILING).expect("expresión regular TRAILING válida"),
        nada: Regex::new(NADA).expect("expresión regular NADA válida"),
        blanks: Regex::new(BLANKS).expect("expresión regular BLANKS válida"),
    })
}

/// ECMAScript `SameValueWhitespace` — what `trim` / `trimEnd` strip. Rust's `char::is_whitespace`
/// is the Unicode `White_Space` set, which **includes** U+0085 (NEL) and **excludes** U+FEFF (BOM);
/// JS is the opposite on those two, so it is `is_whitespace` minus NEL plus BOM.
fn js_whitespace(c: char) -> bool {
    c == '\u{FEFF}' || (c != '\u{0085}' && c.is_whitespace())
}

/// The text cut at the JS line terminators: each line's text and the terminator after it (empty
/// for the last line). `\r\n` is two terminators with an empty line between, as JS `m` sees it.
fn js_lines(s: &str) -> Vec<(&str, &str)> {
    let mut out = Vec::new();
    let mut start = 0;
    for (i, c) in s.char_indices() {
        if matches!(c, '\n' | '\r' | '\u{2028}' | '\u{2029}') {
            out.push((&s[start..i], &s[i..i + c.len_utf8()]));
            start = i + c.len_utf8();
        }
    }
    out.push((&s[start..], ""));
    out
}

/// `assumptionOf` (`src/shared/assumption.ts:12`): the agent's assumed line(s), or `null`.
///
/// `text ?? ''`, then every `LINE` match's group 1, stripped of a trailing `**`/`__`, trimmed, and
/// dropped when empty or a one-word "nothing". The survivors are joined with a space; if the result
/// is longer than `MAX` **UTF-16 code units** (JS `.length`), it is cut to `MAX - 1` units,
/// right-trimmed, and finished with `…`.
pub fn assumption_of(text: Option<String>) -> Result<Option<String>, String> {
    let re = re();
    let s = text.unwrap_or_default();
    let mut found: Vec<String> = Vec::new();
    for (line, _) in js_lines(&s) {
        let Some(cap) = re.line.captures(line) else {
            continue;
        };
        let raw = cap.get(1).map(|m| m.as_str()).unwrap_or("");
        let v = re
            .trailing
            .replace(raw, "")
            .trim_matches(js_whitespace)
            .to_string();
        if !v.is_empty() && !re.nada.is_match(&v) {
            found.push(v);
        }
    }
    if found.is_empty() {
        return Ok(None);
    }
    let all = found.join(" ");
    let units = utf16::units(&all);
    if units.len() > MAX {
        Ok(Some(format!(
            "{}…",
            utf16::slice(&units, 0, MAX - 1).trim_end_matches(js_whitespace)
        )))
    } else {
        Ok(Some(all))
    }
}

/// `withoutAssumption` (`src/shared/assumption.ts:25`): the text with every `LINE` line removed.
///
/// `LINE` is global, so every matching line loses its text (its terminator stays); then every run
/// of three or more newlines collapses to two (`/g`), and the whole thing is trimmed.
pub fn without_assumption(text: String) -> Result<String, String> {
    let re = re();
    let mut without = String::with_capacity(text.len());
    for (line, end) in js_lines(&text) {
        if !re.line.is_match(line) {
            without.push_str(line);
        }
        without.push_str(end);
    }
    let collapsed = re.blanks.replace_all(&without, "\n\n");
    Ok(collapsed.trim_matches(js_whitespace).to_string())
}

#[cfg(test)]
mod pruebas {
    use super::*;

    /// Casos de la prueba de la app: línea final, negrita/viñeta/inglés, junta varias, «nada»,
    /// no-coincidencia, undefined; y el recorte del texto con `withoutAssumption`.
    #[test]
    fn coincide_con_js() {
        assert_eq!(
            assumption_of(Some("x\nSupuse: a".into())).unwrap(),
            Some("a".into())
        );
        assert_eq!(without_assumption("x\nSupuse: a".into()).unwrap(), "x");
        assert_eq!(
            assumption_of(Some("**Supuse:** b".into())).unwrap(),
            Some("b".into())
        );
        assert_eq!(
            assumption_of(Some("- Supuse: c".into())).unwrap(),
            Some("c".into())
        );
        assert_eq!(
            assumption_of(Some("I assumed: d".into())).unwrap(),
            Some("d".into())
        );
        assert_eq!(
            assumption_of(Some("Supuse: e\nSupuse: f".into())).unwrap(),
            Some("e f".into())
        );
        assert_eq!(assumption_of(Some("Supuse: nada".into())).unwrap(), None);
        assert_eq!(assumption_of(Some("Supongo que sí".into())).unwrap(), None);
        assert_eq!(assumption_of(None).unwrap(), None);
    }

    /// Lo que JS sin `u` hace distinto del regex de Rust, comprobado en Node.
    #[test]
    fn semantica_de_js() {
        assert_eq!(
            assumption_of(Some("x\rSupuse: a".into())).unwrap(),
            Some("a".into())
        );
        assert_eq!(
            assumption_of(Some("x\u{2028}Supuse: a\u{2029}y".into())).unwrap(),
            Some("a".into())
        );
        assert_eq!(
            assumption_of(Some("Supuse: a\rb".into())).unwrap(),
            Some("a".into())
        );
        assert_eq!(
            assumption_of(Some("Supuse: \u{FEFF}a".into())).unwrap(),
            None
        );
        assert_eq!(
            assumption_of(Some("Supuse: \u{85}a".into())).unwrap(),
            Some("\u{85}a".into())
        );
        assert_eq!(assumption_of(Some("Supu\u{17F}e: a".into())).unwrap(), None);
        assert_eq!(
            without_assumption("a\n\n\n\nb\n\n\n\nc".into()).unwrap(),
            "a\n\nb\n\nc"
        );
        assert_eq!(
            without_assumption("a\r\nSupuse: x\r\nb".into()).unwrap(),
            "a\r\n\r\nb"
        );
    }
}
