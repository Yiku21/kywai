//! The Rust port of `src/shared/setupTool.ts`.

#![forbid(unsafe_code)]

use crate::js;
use regex::Regex;
use serde_json::Value;
use std::sync::OnceLock;

const BUILT_IN: &str = "node brew python uv claude codex gemini hermes muse lmstudio ollama colibri airllm skillspector";

/// `parseSetupToolId` (`setupTool.ts:10`). `$` without `/m` is the end in both engines.
pub fn parse_setup_tool_id(v: Value) -> Result<Value, String> {
    static RE: OnceLock<Regex> = OnceLock::new();
    // INFALLIBLE: expresión fija que siempre compila
    let re = RE.get_or_init(|| Regex::new("^(cli|account):[A-Za-z0-9_.-]{1,64}$").expect("regex"));
    match &v {
        Value::String(s) if BUILT_IN.split(' ').any(|b| b == s) || re.is_match(s) => Ok(v),
        _ => Err("Programa no válido".into()),
    }
}

/// `a.<p>` throws only on `null`/`undefined`.
fn read(a: &Value, p: &str) -> Result<(), String> {
    let kind = if a.is_null() { "null" } else { "undefined" };
    // recorded-literal: el mensaje de V8 al leer una propiedad de null/undefined.
    if a.is_null() || js::is_undefined(a) {
        return Err(format!("Cannot read properties of {kind} (reading '{p}')"));
    }
    Ok(())
}

/// JS truthiness of `a.accountId` (`undefined`, `null`, `''`, `0`, `-0` and `NaN` are falsy).
fn truthy(v: Option<&Value>) -> bool {
    match v.map(|v| (v, js::as_number(v))) {
        None | Some((Value::Null, _)) => false,
        Some((_, Some(f))) => f != 0.0 && !f.is_nan(),
        Some((v, _)) => !js::is_undefined(v) && v != "" && v != &Value::Bool(false),
    }
}

/// `${v}` as UTF-16 units: an array joins its items with `,` (`null`/`undefined` empty).
fn units(v: Option<&Value>) -> Vec<u16> {
    let text = match v {
        Some(v) if js::string_units(v).is_some() => return js::string_units(v).unwrap_or_default(),
        Some(Value::Array(items)) => {
            let item = |i: &Value| (!i.is_null() && !js::is_undefined(i)).then(|| units(Some(i)));
            return items
                .iter()
                .map(|i| item(i).unwrap_or_default())
                .collect::<Vec<_>>()
                .join(&[44][..]);
        }
        Some(v) if js::as_number(v).is_some() => {
            js::number_to_string(js::as_number(v).unwrap_or(0.0))
        }
        None => "undefined".into(),
        Some(v) if js::is_undefined(v) => "undefined".into(),
        Some(Value::Object(_)) => "[object Object]".into(),
        Some(v) => v.to_string(),
    };
    text.encode_utf16().collect()
}

/// `loginToolOf` (`setupTool.ts:19`) with the `accountId` passed apart (`programToolOf` drops it).
fn login(a: &Value, account: Option<&Value>) -> Option<Value> {
    let p = a
        .get("provider")
        .and_then(Value::as_str)
        .unwrap_or_default();
    let tagged = |tag: &str| {
        Some(js::utf16_string(
            &[tag.encode_utf16().collect(), units(a.get("id"))].concat(),
        ))
    };
    match p {
        "cli" => tagged("cli:"),
        "claude" | "codex" | "gemini" if truthy(account) => tagged("account:"),
        "claude" | "codex" | "gemini" | "hermes" | "muse" => Some(Value::String(p.into())),
        _ => None,
    }
}

pub fn login_tool_of(a: Value) -> Result<Option<Value>, String> {
    read(&a, "provider").map(|()| login(&a, a.get("accountId")))
}

/// `programToolOf` (`setupTool.ts:38`): reads `a.id` first, then logs in without `accountId`.
pub fn program_tool_of(a: Value) -> Result<Option<Value>, String> {
    read(&a, "id").map(|()| login(&a, None))
}

/// `installOrder` (`setupTool.ts:28`): `[...tools]`, `undefined` to the end uncompared, and
/// `rank(null.id)` throws once the comparator runs.
pub fn install_order(tools: Value) -> Result<Value, String> {
    let mut all = match tools {
        Value::Array(items) => items,
        Value::String(s) => s.chars().map(|c| Value::String(c.into())).collect(),
        // recorded-literal: `[...x]` de algo que no es iterable.
        _ => return Err("tools is not iterable".into()),
    };
    let (mut list, undef): (Vec<_>, Vec<_>) = all.drain(..).partition(|t| !js::is_undefined(t));
    if list.len() > 1 && list.iter().any(Value::is_null) {
        read(&Value::Null, "id")?;
    }
    let rank = |t: &Value| match t.get("id").and_then(Value::as_str) {
        Some("brew") => 0.0,
        Some("node" | "python") => 1.0,
        _ => 2.0,
    };
    js::sort(&mut list, |a, b| rank(a) - rank(b));
    Ok(Value::Array([list, undef].concat()))
}

#[cfg(test)]
mod pruebas {
    use super::*;
    use serde_json::json;

    #[test]
    fn coincide_con_js() {
        assert!(parse_setup_tool_id(json!("cli:a\n")).is_err());
        let order = install_order(json!([{"id": "x"}, null, {"id": "brew"}]));
        assert_eq!(
            order.unwrap_err(),
            "Cannot read properties of null (reading 'id')"
        );
        let a =
            json!({"id": [1, "a", null], "provider": "claude", "accountId": {"$undefined": true}});
        assert_eq!(login_tool_of(a.clone()).unwrap(), Some(json!("claude")));
        assert_eq!(
            login_tool_of(json!({"id": [1, "a", null], "provider": "cli"})).unwrap(),
            Some(json!("cli:1,a,"))
        );
        assert_eq!(
            program_tool_of(json!({"id": "c", "provider": "codex", "accountId": "x"})).unwrap(),
            Some(json!("codex"))
        );
    }
}
