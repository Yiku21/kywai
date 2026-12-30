//! The Rust port of `src/shared/remoteBrowser.ts`.
//!
//! Replace each `unimplemented!` with the port of the source function. Return `Err` where
//! the source throws or raises: the caller gets an error there too. After changing a
//! signature, run `rust-anything refresh` to regenerate the bindings. `rust-anything diff` checks
//! behavior against what the source recorded.

#![forbid(unsafe_code)]

use std::sync::OnceLock;

use fancy_regex::Regex;
use serde_json::Value;
use unicode_normalization::UnicodeNormalization;
use url::Url;

/// The nine tool names an agent sees when the browser extension is connected and on
/// (`src/shared/remoteBrowser.ts:7`): exact strings, compared with `Array.prototype.includes`.
const TOOL_NAMES: [&str; 9] = [
    "mi_navegador_pestanas",
    "mi_navegador_leer",
    "mi_navegador_captura",
    "mi_navegador_ir",
    "mi_navegador_atras",
    "mi_navegador_desplazar",
    "mi_navegador_clic",
    "mi_navegador_escribir",
    "mi_navegador_tecla",
];

/// `isRemoteBrowserTool` (`src/shared/remoteBrowser.ts:23`): a `typeof name === 'string'` guard
/// followed by `REMOTE_BROWSER_TOOL_NAMES.includes(name)`. Any non-string (`null`, `undefined`,
/// a number, an object like the random generated ones, an array) fails the `typeof` guard, so it
/// returns `false` exactly as the source does; a string returns `true` only for one of `TOOL_NAMES`.
pub fn is_remote_browser_tool(name: Value) -> Result<bool, String> {
    match name {
        Value::String(ref s) => Ok(TOOL_NAMES.contains(&s.as_str())),
        _ => Ok(false),
    }
}

/// `SENSITIVE_LABEL` (`src/shared/remoteBrowser.ts:29`): a case-insensitive search for the words
/// that mean pay, buy, delete, send or publish. The source has no `u` flag, so its `\b` and `\w`
/// are ASCII while the `ó` literal keeps its own code point — the two cannot share `(?-u)` (the
/// crate rejects a non-ASCII literal under `(?-u)`), so unicode mode stays on for `ó` and the ASCII
/// word-ness is spelled out: `\w` becomes `[A-Za-z0-9_]`, and the surrounding `\b` become an
/// start-or-non-word lookbehind and a non-word-or-end lookahead. A code point outside ASCII (an
/// accent, an emoji, a CJK glyph) is a non-word char here, so a boundary can sit between an ASCII
/// keyword and one — `compraré` still matches, and `ó`/`Ó` both match under `(?i)`.
fn sensitive_regex() -> &'static Regex {
    static R: OnceLock<Regex> = OnceLock::new();
    R.get_or_init(|| {
        Regex::new(
            r"(?i)(?:(?:^|(?<=[^A-Za-z0-9_])))(?:pagar|pago|comprar|compra|pedir|realizar pedido|confirmar (?:pedido|compra|pago)|suscrib[A-Za-z0-9_]*|donar|transferi[A-Za-z0-9_]*|enviar dinero|borrar|eliminar|suprimir|vaciar|cerrar cuenta|dar de baja|cancelar (?:suscripci[oó]n|cuenta|pedido)|enviar|publicar|postear|tuitear|firmar|aceptar y continuar|pay|purchase|buy|checkout|place order|order now|subscribe|donate|transfer|send money|delete|remove|erase|close account|cancel (?:subscription|account|order)|send|post|publish|submit|sign)(?![A-Za-z0-9_])",
        )
        .expect("SENSITIVE_LABEL is a valid regex")
    })
}

/// `sensitiveLabel` (`src/shared/remoteBrowser.ts:31`): `SENSITIVE_LABEL.test(label.normalize('NFC'))`.
/// NFC-normalize first (what the source does), then an unanchored case-insensitive search.
pub fn sensitive_label(label: String) -> Result<bool, String> {
    // Without the `u` flag, JS's `/i` never folds U+017F (ſ) to `s` nor U+212A (Kelvin) to `k`, and
    // treats both as non-word chars; Unicode `(?i)` folds them, so they become a neutral non-word char.
    let text: String = label
        .nfc()
        .map(|c| if c == '\u{17F}' || c == '\u{212A}' { '\u{FFFD}' } else { c })
        .collect();
    sensitive_regex()
        .is_match(&text)
        .map_err(|e| e.to_string())
}

/// `hostOf` (`src/shared/remoteBrowser.ts:36`): the host (without a leading `www.`) of an `http`/`https`
/// URL, lowercased, or `''` for any other scheme or an unparseable address. `Url::parse` is the
/// WHATWG parser the source's `new URL` uses: it lowercases the host for the special `http`/`https`
/// schemes, so `host_str()` already matches `u.hostname`, and it errors on the junk the source throws on.
pub fn host_of(url_str: String) -> Result<String, String> {
    match Url::parse(&url_str) {
        Ok(u) if u.scheme() == "https" || u.scheme() == "http" => {
            let host = u.host_str().unwrap_or("");
            let host = host.strip_prefix("www.").unwrap_or(host);
            Ok(host.to_ascii_lowercase())
        }
        _ => Ok(String::new()),
    }
}

#[cfg(test)]
mod pruebas {
    use super::*;
    use serde_json::json;

    /// The app test's cases: the nine tool names and a couple of near-misses, plus the read list is
    /// a subset of the tool names.
    #[test]
    fn coincide_con_js() {
        assert!(is_remote_browser_tool(json!("mi_navegador_clic")).unwrap());
        assert!(!is_remote_browser_tool(json!("navegador_clic")).unwrap());
        assert!(!is_remote_browser_tool(json!("mi_navegador_describir")).unwrap());
        // A random generated object, a number, null and undefined all fail the `typeof` guard.
        assert!(!is_remote_browser_tool(json!({"2": 4, "10": 3, "zebra": 1})).unwrap());
        assert!(!is_remote_browser_tool(json!(5)).unwrap());
        assert!(!is_remote_browser_tool(json!(null)).unwrap());
        assert!(!is_remote_browser_tool(json!({ "$undefined": true })).unwrap());
        for t in TOOL_NAMES {
            assert!(is_remote_browser_tool(json!(t)).unwrap());
        }
    }

    /// `sensitiveLabel` (`src/shared/remoteBrowser.ts:29`): pay/buy/delete/send words match, plain
    /// words do not; an accent right after a keyword does not break the ASCII `\b`.
    #[test]
    fn etiqueta_sensible() {
        for l in [
            "Pagar ahora",
            "Comprar",
            "Eliminar cuenta",
            "Enviar",
            "Publicar",
            "Confirmar pedido",
            "Delete",
            "Place order",
            "Send money",
            "Sign in",
            "Post",
        ] {
            assert!(sensitive_label(l.to_string()).unwrap(), "{l}");
        }
        for l in [
            "Guardar",
            "Siguiente",
            "Buscar",
            "Cancelar",
            "Ver detalles",
            "Guardar borrador",
        ] {
            assert!(!sensitive_label(l.to_string()).unwrap(), "{l}");
        }
        // ASCII `\b`/`\w` treat an accent as a non-word char, so the boundary survives.
        assert!(sensitive_label("compraré".to_string()).unwrap());
    }

    /// `hostOf` (`src/shared/remoteBrowser.ts:36`): http/https give the stripped, lowercased host;
    /// other schemes and junk give ''.
    #[test]
    fn anfitrion() {
        assert_eq!(
            host_of("https://www.Ejemplo.com/a?b=1".to_string()).unwrap(),
            "ejemplo.com"
        );
        assert_eq!(host_of("http://x.org".to_string()).unwrap(), "x.org");
        assert_eq!(
            host_of("https://www.Ejemplo.com/a".to_string()).unwrap(),
            "ejemplo.com"
        );
        for bad in [
            "chrome://settings",
            "file:///etc/passwd",
            "javascript:alert(1)",
            "no es url",
        ] {
            assert_eq!(host_of(bad.to_string()).unwrap(), "", "{bad}");
        }
    }
}
