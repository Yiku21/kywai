//! The Rust port of `src/shared/blockedNotice.ts`.
//!
//! The source regexes have no `u` flag, so each is rewritten for that meaning: `\s` is the JS
//! set (`SP`: with U+FEFF, without U+0085), `\d` and `\b` are ASCII (the literals hold no `k`
//! or `s`, so `/i` folds the same), and a `/m` `^` is `BOL` (start, or after `\n`, `\r`, U+2028, U+2029). `fancy_regex`
//! gives the look-around and backtracking of the italic rule. Every class is BMP, so chars match
//! as JS's UTF-16 units do.

#![forbid(unsafe_code)]

use fancy_regex::{Regex, RegexBuilder};
use std::sync::OnceLock;

const SP: &str = r"[\t\n\x0B\x0C\r \x{A0}\x{1680}\x{2000}-\x{200A}\x{2028}\x{2029}\x{202F}\x{205F}\x{3000}\x{FEFF}]";
const BOL: &str = r"(?<![^\n\r\x{2028}\x{2029}])";

/// The source patterns in order: `TEAM_SECTION`, `TEAM_SECTION_INLINE`, then the seven
/// `plainNotice` replaces with their replacement.
fn res() -> &'static Vec<(Regex, &'static str)> {
    static R: OnceLock<Vec<(Regex, &'static str)>> = OnceLock::new();
    R.get_or_init(|| {
        let team = format!(r"(?:#{{1,6}}{SP}*|\*\*){SP}*(?i:para la memoria|habilidad nueva)(?![A-Za-z0-9_])");
        [
            (format!(r"{BOL}{SP}{{0,3}}{team}"), ""),
            (format!(r"{SP}{team}(?s:.)*\z"), ""),
            (r"```[^\n]*\n?".into(), ""),
            (format!(r"{BOL}{SP}{{0,3}}#{{1,6}}{SP}+"), ""),
            (format!(r"{BOL}{SP}*>{SP}?"), ""),
            (format!(r"{BOL}{SP}*(?:[-*•]|[0-9]+[.)]){SP}+"), ""),
            (r"\*\*|__|`".into(), ""),
            (format!(r#"(\A|{SP}|[(«"])\*((?!{SP}).[^*\n]*?(?!{SP}).|(?!{SP}).)\*(?={SP}|[).,;:!?»"]|\z)"#), "$1$2"),
            (format!("{SP}+"), " "),
        ]
        .into_iter()
        .map(|(p, r)| (RegexBuilder::new(&p).backtrack_limit(usize::MAX).build().expect("patrón de blockedNotice válido"), r))
        .collect()
    })
}

fn js_trim(s: &str) -> String {
    s.trim_matches(|c: char| (c.is_whitespace() && c != '\u{85}') || c == '\u{FEFF}')
        .to_string()
}

/// `s.replace(re, r)` for the pattern at `i` (`n == 0`: every match, as `/g`).
fn rep(i: usize, s: &str, n: usize) -> Result<String, String> {
    let (re, r) = &res()[i];
    Ok(re
        .try_replacen(s, n, *r)
        .map_err(|e| e.to_string())?
        .into_owned())
}

/// Port of `withoutTeamNotes` (`src/shared/blockedNotice.ts:10`).
pub fn without_team_notes(text: String) -> Result<String, String> {
    let m = res()[0].0.find(&text).map_err(|e| e.to_string())?;
    Ok(js_trim(&text[..m.map_or(text.len(), |m| m.start())]))
}

/// Port of `plainNotice` (`src/shared/blockedNotice.ts:20`).
pub fn plain_notice(text: String) -> Result<String, String> {
    Ok(js_trim(&(2..9).try_fold(text, |s, i| rep(i, &s, 0))?))
}

/// Port of `cleanBlockedError` (`src/shared/blockedNotice.ts:36`).
pub fn clean_blocked_error(error: String) -> Result<String, String> {
    plain_notice(without_team_notes(rep(1, &error, 1)?)?)
}

#[cfg(test)]
mod pruebas {
    use super::*;

    /// Lo que el regex de Rust haría distinto que JS sin `u`.
    #[test]
    fn semantica_de_js() {
        let p = |t: &str| plain_notice(t.into()).unwrap();
        assert_eq!(p("a\r# b"), "a b");
        assert_eq!(p("a\u{2028}- b"), "a b");
        assert_eq!(p(" *a*`*"), "a*");
        assert_eq!(p("\u{85}a\u{FEFF}"), "\u{85}a");
        assert_eq!(
            without_team_notes("x\r## Para la memoria y".into()).unwrap(),
            "x"
        );
    }
}
