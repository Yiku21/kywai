//! The Rust port of `src/shared/planningRow.ts`.
//!
//! Replace each `unimplemented!` with the port of the source function. Return `Err` where
//! the source throws or raises: the caller gets an error there too. After changing a
//! signature, run `rust-anything refresh` to regenerate the bindings. `rust-anything diff` checks
//! behavior against what the source recorded.

#![forbid(unsafe_code)]

use crate::js::{as_number, is_undefined, sort, undefined};
use serde_json::{Map, Value};

/// JS `obj.prop`: reading a property of `null`/`undefined` throws the same `TypeError` JS does;
/// everything else reads the field, which is `undefined` (here `None`) when `obj` is not an
/// object or the field is absent.
fn read_prop<'a>(o: &'a Value, p: &'static str) -> Result<Option<&'a Value>, String> {
    if o.is_null() {
        Err(format!("Cannot read properties of null (reading '{p}')"))
    } else if is_undefined(o) {
        Err(format!(
            "Cannot read properties of undefined (reading '{p}')"
        ))
    } else {
        Ok(o.get(p))
    }
}

/// Port of `planningRowAgent` (`src/shared/planningRow.ts:8`).
pub fn planning_row_agent(
    last: Value,
    tasks: Vec<Value>,
    planner: String,
) -> Result<Value, String> {
    // `tasks.filter((t) => t.runId === last.runId && ...)`: the callback reads `t.runId` and
    // `last.runId` (in that order, per task), so a null/undefined `t` or `last` throws there;
    // the filter preserves the source order of the survivors.
    let mut mine: Vec<Value> = Vec::new();
    for t in &tasks {
        let t_run = read_prop(t, "runId")?;
        let last_run = read_prop(&last, "runId")?;
        if t_run != last_run {
            continue;
        }
        let status = t.get("status").and_then(Value::as_str);
        if status == Some("done") || status == Some("failed") || status == Some("cancelled") {
            continue;
        }
        mine.push(t.clone());
    }
    // `.sort((a, b) => a.createdAt - b.createdAt)`: V8's stable TimSort, on the JS number
    // difference (a missing time is `undefined`, so the difference is `NaN`, as in JS).
    sort(&mut mine, |a, b| {
        match (
            a.get("createdAt").and_then(as_number),
            b.get("createdAt").and_then(as_number),
        ) {
            (Some(a), Some(b)) => a - b,
            _ => f64::NAN,
        }
    });
    // `if (mine.length) return { agentId: mine[0].agentId, planning: false }`.
    if let Some(first) = mine.first() {
        let mut obj = Map::new();
        obj.insert(
            "agentId".to_string(),
            read_prop(first, "agentId")?
                .cloned()
                .unwrap_or_else(undefined),
        );
        obj.insert("planning".to_string(), Value::Bool(false));
        return Ok(Value::Object(obj));
    }
    // `if (last.direct) return { agentId: last.direct.agentId, planning: false }`: `direct` is
    // an object or `undefined`; a null/undefined one is falsy and falls through.
    match read_prop(&last, "direct")? {
        Some(direct) if !direct.is_null() && !is_undefined(direct) => {
            let mut obj = Map::new();
            obj.insert(
                "agentId".to_string(),
                read_prop(direct, "agentId")?
                    .cloned()
                    .unwrap_or_else(undefined),
            );
            obj.insert("planning".to_string(), Value::Bool(false));
            Ok(Value::Object(obj))
        }
        // `return { agentId: planner, planning: true }`.
        _ => {
            let mut obj = Map::new();
            obj.insert("agentId".to_string(), Value::String(planner));
            obj.insert("planning".to_string(), Value::Bool(true));
            Ok(Value::Object(obj))
        }
    }
}
