//! The Rust port of `src/shared/publicarText.ts`.
//!
//! The source regexes carry the `u` flag, so `\p{L}` and `\p{N}` keep their Unicode
//! general-category meaning (fancy-regex uses the same tables), and `\s` is the ECMAScript
//! WhiteSpace set: Rust's `\s` omits U+FEFF and the class is written as `SP` to match JS. Every
//! pattern is BMP-only, so chars match as JS's UTF-16 units do; a lone surrogate never arrives
//! (index.cjs rejects ill-formed arguments before the wire call).

#![forbid(unsafe_code)]

use fancy_regex::Regex;
use serde_json::{Value, json};
use std::collections::HashSet;
use std::sync::OnceLock;

/// The ECMAScript WhiteSpace set (U+FEFF included, U+0085 excluded), as `\s` means in JS.
const SP: &str = r"[\t\n\x0B\x0C\r \x{A0}\x{1680}\x{2000}-\x{200A}\x{2028}\x{2029}\x{202F}\x{205F}\x{3000}\x{FEFF}]";

/// The three source patterns: `TAG`, `ONLY_TAGS`, `TRAILING_TAGS`, and the `normalizeTag` cull.
fn res() -> &'static Regexes {
    static R: OnceLock<Regexes> = OnceLock::new();
    R.get_or_init(|| Regexes {
        tag: Regex::new(r"#[\p{L}\p{N}_]+").expect("TAG válido"),
        only: Regex::new(&format!(r"^(?:#[\p{{L}}\p{{N}}_]+{SP}*)+$")).expect("ONLY_TAGS válido"),
        trailing: Regex::new(&format!(r"(?:{SP}+#[\p{{L}}\p{{N}}_]+)+{SP}*$"))
            .expect("TRAILING_TAGS válido"),
        cull: Regex::new(r"[^\p{L}\p{N}_]").expect("cull válido"),
    })
}

struct Regexes {
    tag: Regex,
    only: Regex,
    trailing: Regex,
    cull: Regex,
}

/// ECMAScript `String.prototype.trim` / `trimEnd`: trim the WhiteSpace set (Rust's own
/// `is_whitespace` is the opposite on U+0085 and U+FEFF).
fn js_whitespace(c: char) -> bool {
    (c.is_whitespace() && c != '\u{85}') || c == '\u{FEFF}'
}

fn js_trim(s: &str) -> &str {
    s.trim_matches(js_whitespace)
}

fn js_trim_end(s: &str) -> &str {
    s.trim_end_matches(js_whitespace)
}

/// `tags.unshift(...matches)`: prepend the whole run, keeping its order.
fn unshift(tags: &mut Vec<String>, items: Vec<String>) {
    let mut block = items;
    block.append(tags);
    *tags = block;
}

/// Every match of `re` in `s`, left to right (what `String.prototype.match` with the `g` flag
/// returns), or the source's error.
fn tag_matches(re: &Regex, s: &str) -> Result<Vec<String>, String> {
    re.find_iter(s)
        .map(|m| m.map(|m| m.as_str().to_string()).map_err(|e| e.to_string()))
        .collect()
}

/// Port of `splitHashtags` (`src/shared/publicarText.ts:13`).
pub fn split_hashtags(caption: String) -> Result<Value, String> {
    let r = res();
    let normalized = caption.replace("\r\n", "\n").replace('\r', "\n");
    let mut lines: Vec<&str> = js_trim_end(&normalized).split('\n').collect();
    let mut tags: Vec<String> = Vec::new();

    // JS: while the last line, trimmed, is empty or only tags, pop it and collect its tags. Popping
    // first (and pushing a non-tag line back) is what makes the loop borrow-free.
    while let Some(last) = lines.pop() {
        let t = js_trim(last);
        let only_tags = t.is_empty() || r.only.is_match(t).map_err(|e| e.to_string())?;
        if !only_tags {
            lines.push(last);
            break;
        }
        unshift(&mut tags, tag_matches(&r.tag, last)?);
    }

    if let Some(last) = lines.last_mut()
        && let Ok(Some(m)) = r.trailing.find(last)
    {
        let matched = &last[m.start()..m.end()];
        unshift(&mut tags, tag_matches(&r.tag, matched)?);
        *last = &last[..m.start()];
    }

    let joined = lines.join("\n");
    let body = js_trim(&joined).to_string();
    let mut seen = HashSet::new();
    let mut unique: Vec<String> = Vec::new();
    for t in tags {
        if seen.insert(t.clone()) {
            unique.push(t);
        }
    }
    Ok(json!({ "body": body, "tags": unique }))
}

/// Port of `normalizeTag` (`src/shared/publicarText.ts:31`).
pub fn normalize_tag(input: String) -> Result<String, String> {
    let clean = res().cull.replace_all(&input, "").into_owned();
    Ok(if clean.is_empty() {
        String::new()
    } else {
        format!("#{clean}")
    })
}

/// Port of `joinCaption` (`src/shared/publicarText.ts:37`).
pub fn join_caption(body: String, tags: Vec<String>) -> Result<String, String> {
    let b = js_trim(&body);
    Ok(if tags.is_empty() {
        b.to_string()
    } else {
        let sep = if b.is_empty() { "" } else { "\n\n" };
        format!("{b}{sep}{}", tags.join(" "))
    })
}

#[cfg(test)]
mod pruebas {
    use super::*;

    #[test]
    fn ejemplos_de_la_prueba() {
        assert_eq!(
            split_hashtags("Un gato resuelve el robo 🧀\n\n#gatos #misterio".into()).unwrap(),
            json!({ "body": "Un gato resuelve el robo 🧀", "tags": ["#gatos", "#misterio"] })
        );
        assert_eq!(
            split_hashtags("Uno #a\nDos\n#b #a".into()).unwrap(),
            json!({ "body": "Uno #a\nDos", "tags": ["#b", "#a"] })
        );
        assert_eq!(
            normalize_tag(" #Gatos listos! ".into()).unwrap(),
            "#Gatoslistos"
        );
        assert_eq!(normalize_tag("##".into()).unwrap(), "");
        assert_eq!(
            join_caption("Hola".into(), vec!["#a".into(), "#b".into()]).unwrap(),
            "Hola\n\n#a #b"
        );
        assert_eq!(join_caption(" Hola ".into(), vec![]).unwrap(), "Hola");
        assert_eq!(join_caption("".into(), vec!["#a".into()]).unwrap(), "#a");
    }
}
