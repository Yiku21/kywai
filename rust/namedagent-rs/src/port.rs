//! The Rust port of `src/shared/namedAgent.ts`.
//!
//! Replace each `unimplemented!` with the port of the source function. Return `Err` where
//! the source throws or raises: the caller gets an error there too. After changing a
//! signature, run `rust-anything refresh` to regenerate the bindings. `rust-anything diff` checks
//! behavior against what the source recorded.

#![forbid(unsafe_code)]

use regex::Regex;
use unicode_normalization::UnicodeNormalization;

use crate::utf16;

/// Port of `fold` (`src/shared/namedAgent.ts:5`): `.normalize('NFD')` then `.replace(/[̀-ͯ]/g, '')`
/// — decompose and drop the combining diacritical marks U+0300–U+036F (all BMP, so a code point
/// is one UTF-16 unit) — then `.toLowerCase()`.
fn fold(s: &str) -> String {
    let mut decomposed = String::with_capacity(s.len());
    for c in s.nfd() {
        if !('\u{0300}'..='\u{036f}').contains(&c) {
            decomposed.push(c);
        }
    }
    decomposed.to_lowercase()
}

/// The source `/\s+/g` and `String.prototype.trim` both key off the ECMAScript `WhiteSpace` set.
/// It is the Unicode `White_Space` property minus U+0085 (NEL) plus U+FEFF (ZWNBSP): JS's `\s`
/// excludes NEL and includes ZWNBSP where Rust's `char::is_whitespace` does the opposite.
fn is_js_whitespace(c: char) -> bool {
    c == '\u{feff}' || (c.is_whitespace() && c != '\u{0085}')
}

/// Port of `agentNamedIn` (`src/shared/namedAgent.ts:12`).
pub fn agent_named_in(agent_name: String, text: String) -> Result<bool, String> {
    // `const name = fold(agentName).trim()`: JS `trim` removes the ECMAScript whitespace set (keeps
    // NEL, removes U+FEFF), not Rust's `str::trim` set. `name.length` is UTF-16 code units.
    let name = fold(&agent_name);
    let name = name.trim_matches(is_js_whitespace);
    if utf16::units(name).len() < 3 {
        return Ok(false);
    }
    // `const body = fold(text)`.
    let body = fold(&text);

    // `[...new Set([name, name.replace(/\s+/g, '')])]`: the name as-is and the name with whitespace
    // runs removed. A `Set` de-duplicates, but the result is a boolean, so dups and order do not
    // matter — only whether any candidate matches.
    let joined: String = name.chars().filter(|c| !is_js_whitespace(*c)).collect();

    for k in [name, &joined] {
        // `const key = k.replace(/[^a-z0-9 ]/g, '')`: keep only lowercase ASCII letters, digits and
        // spaces. Every survivor is ASCII, so `key.length` is the same in bytes, code points and
        // UTF-16 units — `.len()` here is exact.
        let key: String = k
            .chars()
            .filter(|&c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == ' ')
            .collect();
        if key.len() < 3 {
            continue;
        }
        // `new RegExp(`(^|[^a-z0-9])${key}([^a-z0-9]|$)`).test(body)`. `key` is `[a-z0-9 ]` only, so
        // it carries no metacharacters (escaped anyway) and the pattern never throws. `^`/`$` bound
        // the whole string (no `m` flag), as in JS; `[^a-z0-9]` matches any one code point that is
        // not a lowercase ASCII letter or digit — the same boundaries the BMP-and-astral text a
        // Rust `String` can hold.
        let pattern = format!("(^|[^a-z0-9]){}([^a-z0-9]|$)", regex::escape(&key));
        if Regex::new(&pattern)
            .expect("key is [a-z0-9 ], so the pattern is valid")
            .is_match(&body)
        {
            return Ok(true);
        }
    }
    Ok(false)
}

#[cfg(test)]
mod pruebas {
    use super::*;

    /// Lo que hace `agentNamedIn` con entradas de la prueba.
    #[test]
    fn coincide_con_js() {
        assert!(
            agent_named_in(
                "Agente kywai".into(),
                "quiero que lo hiciera el Agente kywai para probarlo".into()
            )
            .unwrap()
        );
        assert!(
            agent_named_in(
                "Agente kywai".into(),
                "Estará tarea quisiera que la hiciera @Agentekywai para su prueba".into()
            )
            .unwrap()
        );
        assert!(agent_named_in("Agente kywai".into(), "hazlo con @AGENTEKYWAI.".into()).unwrap());
        assert!(agent_named_in("Codex".into(), "que lo haga codex".into()).unwrap());
        assert!(
            agent_named_in(
                "Hermes".into(),
                "@Hermes se debe de hacer un arreglo".into()
            )
            .unwrap()
        );
        assert!(
            !agent_named_in("Codex".into(), "revisa el codexample de la carpeta".into()).unwrap()
        );
        assert!(!agent_named_in("Agente kywai".into(), "el agente de kywai cloud".into()).unwrap());
        assert!(!agent_named_in("Qwen".into(), "usa Qwen3 para esto".into()).unwrap());
        assert!(!agent_named_in("Yo".into(), "yo quiero esto".into()).unwrap());
    }
}
