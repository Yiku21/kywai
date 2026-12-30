//! The Rust port of `src/shared/kywaiFirst.ts`.
//!
//! Replace each `unimplemented!` with the port of the source function. Return `Err` where
//! the source throws or raises: the caller gets an error there too. After changing a
//! signature, run `rust-anything refresh` to regenerate the bindings. `rust-anything diff` checks
//! behavior against what the source recorded.

#![forbid(unsafe_code)]

use std::sync::OnceLock;

use regex::Regex;
use serde_json::Value;
use unicode_normalization::UnicodeNormalization;

/// `TEXT_WORK` and `NOT_FOR_IT` (`src/shared/kywaiFirst.ts:19` and `:23`): case-sensitive,
/// unanchored searches of the short text tasks and of the tasks that need seeing, running,
/// navigating or coding. The `(^|[^a-z])` prefix matches a stem at the start of the (already
/// lowercased) text, or after any code unit that is not `a`–`z`, exactly as the source's flag-less
/// regexes run; `NOT_FOR_IT`'s `run ` keeps its trailing space.
fn regexes() -> (&'static Regex, &'static Regex) {
    static R: OnceLock<(Regex, Regex)> = OnceLock::new();
    let (work, not_work) = R.get_or_init(|| (
        Regex::new(r"(^|[^a-z])(resum|sintetiz|clasific|categoriz|etiquet|orden[ae]|reescrib|reescrev|redact|parafras|traduc|traduz|tradui|corrig|ortograf|extrae|extraer|extrai|titul|formate|simplific|esquema|borrador|summar|classif|categor|rewrit|rephras|translat|proofread|extract|outline|draft|reecri|classe)").expect("TEXT_WORK is a valid regex"),
        Regex::new(r"(^|[^a-z])(imagen|imagenes|image|captura|screenshot|foto|photo|video|audio|pdf|terminal|consola|comando|command|instal|compil|ejecut|execut|run |navegador|browser|web|internet|url|http|program|codigo|code|depur|debug|test|prueba|git|commit|despleg|deploy|servidor|server|base de datos|database)").expect("NOT_FOR_IT is a valid regex"),
    ));
    (work, not_work)
}

/// `plain` (`src/shared/kywaiFirst.ts:25`): NFD-decompose, drop the combining marks U+0300–U+036F
/// (what the source's `/[̀-ͯ]/g` removes right after the decompose), then lowercase. The source has no
/// `u` flag, but every code point in that range is a single BMP code unit, so filtering by code
/// point is the same set of matches.
fn plain(s: &str) -> String {
    s.nfd()
        .filter(|&c| !('\u{0300}'..='\u{036F}').contains(&c))
        .collect::<String>()
        .to_lowercase()
}

/// JS truthiness (`t.continues` under an `if`, `src/shared/kywaiFirst.ts:34`): `false`, `0`, `-0`,
/// `NaN`, `""`, `null`/`undefined` are falsy; other numbers and non-empty strings are truthy, and
/// any array or object (even empty) is truthy.
fn js_truthy(v: &Value) -> bool {
    match v {
        Value::Null => false,
        Value::Bool(b) => *b,
        Value::Number(n) => n.as_f64().is_some_and(|f| f != 0.0 && !f.is_nan()),
        Value::String(s) => !s.is_empty(),
        _ => true,
    }
}

/// `${t.title} ${t.description}` (`src/shared/kywaiFirst.ts:35`): an absent field interpolates as
/// `undefined`; a present one is `String`-coerced, as JS prints `null`, a boolean, a number, or
/// `[object Object]` for anything else.
fn template_field(t: &Value, key: &str) -> String {
    match t.get(key) {
        None => "undefined".to_string(),
        Some(v) => js_string(v),
    }
}

/// `String(v)` for a wire value: the `undefined`/`$num`/`$utf16` markers as JS prints them, and an
/// array as its elements joined with `,` (`null`/`undefined` elements print as empty).
fn js_string(v: &Value) -> String {
    if crate::js::is_undefined(v) {
        return "undefined".to_string();
    }
    if v.get("$num").is_some() {
        return crate::js::number_to_string(crate::js::as_number(v).unwrap_or(f64::NAN));
    }
    if v.get("$utf16").is_some() {
        return crate::js::string_units(v).map(|u| String::from_utf16_lossy(&u)).unwrap_or_default();
    }
    match v {
        Value::String(s) => s.clone(),
        Value::Null => "null".to_string(),
        Value::Bool(b) => (if *b { "true" } else { "false" }).to_string(),
        Value::Number(n) => crate::js::number_to_string(n.as_f64().unwrap_or(f64::NAN)),
        Value::Array(items) => items
            .iter()
            .map(|x| if x.is_null() || crate::js::is_undefined(x) { String::new() } else { js_string(x) })
            .collect::<Vec<_>>()
            .join(","),
        _ => "[object Object]".to_string(),
    }
}

/// `kywaiFirstTask` (`src/shared/kywaiFirst.ts:33`): an easy, text-only task that does not continue
/// a session and is one `TEXT_WORK` does, while `NOT_FOR_IT` does not. `t.difficulty` is read
/// first, so a `null` `t` throws there and an `undefined` `t` (the `{"$undefined": true}` marker)
/// throws there too, as the source does; any other non-object `t` reads every field as `undefined`
/// and returns `false`.
pub fn kywai_first_task(t: Value) -> Result<bool, String> {
    if crate::js::is_undefined(&t) {
        // recorded-literal: V8 throws this reading `difficulty` off `undefined`.
        return Err("Cannot read properties of undefined (reading 'difficulty')".into());
    }
    match &t {
        Value::Null => {
            // recorded-literal: V8 throws this reading `difficulty` off `null`.
            return Err("Cannot read properties of null (reading 'difficulty')".into());
        }
        Value::Object(_) => {}
        // A primitive or array has no own `difficulty`; it is `undefined`, which is not `easy`.
        _ => return Ok(false),
    }

    let difficulty_is_easy = t.get("difficulty").and_then(Value::as_str) == Some("easy");
    let deliverable_is_text = t.get("deliverable").and_then(Value::as_str) == Some("text");
    // `t.continues` under `if`: truthy when present and truthy (absent is falsy).
    let continues = t.get("continues").is_some_and(js_truthy);
    if !difficulty_is_easy || !deliverable_is_text || continues {
        return Ok(false);
    }

    let (work, not_work) = regexes();
    let text = plain(&format!(
        "{} {}",
        template_field(&t, "title"),
        template_field(&t, "description")
    ));
    Ok(work.is_match(&text) && !not_work.is_match(&text))
}

/// `fitsKywaiContext` (`src/shared/kywaiFirst.ts:40`): whether a quick reply's prompt fits, leaving
/// a third of the context free. `contextTokens * 3 * (2 / 3)` is IEEE-754 `f64` in the source's
/// left-to-right order, `Math.floor` is `f64::floor`, and any `NaN` operand makes the `<=` `false`,
/// as every comparison with `NaN` is.
pub fn fits_kywai_context(prompt_chars: f64, context_tokens: f64) -> Result<bool, String> {
    Ok(prompt_chars <= (context_tokens * 3.0 * (2.0 / 3.0)).floor())
}

#[cfg(test)]
mod pruebas {
    use super::*;
    use serde_json::json;

    /// The app test's cases: resumé/classify/rewrite/translate/extract go first; medium, file or
    /// continuing do not; seeing/running/navigating/coding stay; and "ante la duda" stays.
    #[test]
    fn coincide_con_js() {
        let task = |title: &str, pairs: &[(&str, Value)]| {
            let mut m = serde_json::Map::new();
            m.insert("title".into(), json!(title));
            m.insert("description".into(), json!(""));
            m.insert("difficulty".into(), json!("easy"));
            m.insert("deliverable".into(), json!("text"));
            for (k, v) in pairs {
                m.insert((*k).into(), v.clone());
            }
            kywai_first_task(Value::Object(m)).unwrap()
        };
        assert!(task("Resumir las notas de la reunión", &[]));
        assert!(task("Clasificar las reseñas por tema", &[]));
        assert!(task("Reescribir el correo en tono formal", &[]));
        assert!(task("Traducir el texto al inglés", &[]));
        assert!(task(
            "Datos",
            &[(
                "description",
                json!("Extraer los nombres y las fechas del texto")
            )]
        ));
        assert!(task("Summarize the meeting notes", &[]));
        assert!(task("Traduzir o texto para inglês", &[]));
        assert!(task("Réécrire le message", &[]));

        assert!(!task(
            "Resumir el informe",
            &[("difficulty", json!("medium"))]
        ));
        assert!(!task(
            "Resumir el informe",
            &[("difficulty", json!("hard"))]
        ));
        assert!(!task(
            "Resumir el informe",
            &[("deliverable", json!("file"))]
        ));
        assert!(!task("Resumir el informe", &[("continues", json!(true))]));

        assert!(!task("Resumir lo que sale en la captura", &[]));
        assert!(!task("Resumir el vídeo de YouTube", &[]));
        assert!(!task(
            "Resumir esta web",
            &[("description", json!("https://example.com"))]
        ));
        assert!(!task("Traducir los comentarios del código", &[]));
        assert!(!task("Resumir el PDF adjunto", &[]));
        assert!(!task("Ordenar los commits de git", &[]));

        assert!(!task("Responder la consulta", &[]));
        assert!(!task("Explicar cómo funciona el proyecto", &[]));
        assert!(!task("Preparar el plan de lanzamiento", &[]));

        // A `null` or `undefined` task throws reading `difficulty`, as the source does.
        assert!(kywai_first_task(json!(null)).is_err());
        assert!(kywai_first_task(json!({ "$undefined": true })).is_err());
    }

    /// `fitsKywaiContext` (`src/shared/kywaiFirst.ts:44`): floor(context * 3 * 2/3) then `<=`.
    #[test]
    fn cabe_en_el_contexto() {
        assert!(fits_kywai_context(20_000.0, 16_384.0).unwrap());
        assert!(fits_kywai_context(32_768.0, 16_384.0).unwrap());
        assert!(!fits_kywai_context(32_769.0, 16_384.0).unwrap());
        assert!(!fits_kywai_context(60_000.0, 16_384.0).unwrap());
        // NaN anywhere makes the comparison false, like JS.
        assert!(!fits_kywai_context(f64::NAN, 16_384.0).unwrap());
        assert!(!fits_kywai_context(10.0, f64::NAN).unwrap());
    }
}
