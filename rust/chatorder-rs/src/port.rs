//! The Rust port of `src/shared/chatOrder.ts`.
//!
//! Replace each `unimplemented!` with the port of the source function. Return `Err` where
//! the source throws or raises: the caller gets an error there too. After changing a
//! signature, run `rust-anything refresh` to regenerate the bindings. `rust-anything diff` checks
//! behavior against what the source recorded.

#![forbid(unsafe_code)]

use serde_json::Value;

use crate::js::{as_number, is_undefined};

/// JS `obj.prop`: reading a property of `null`/`undefined` throws the same `TypeError` JS does
/// (the source's `?.` only guards the read *after* this one); everything else reads the field,
/// which is `undefined` (here `None`) when `obj` is not an object or the field is absent.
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

/// Port of `reopensWork` (`src/shared/chatOrder.ts:9`).
///
/// Source: `!!before.work && before.work.status !== 'running' && after.work?.status ===
/// 'running' && after.createdAt > before.createdAt`. `work` is only ever an object, `null` or
/// absent, so a present, non-null `work` is the only truthy case.
pub fn reopens_work(before: Value, after: Value) -> Result<bool, String> {
    // `!!before.work && before.work.status !== 'running'`: the block exists and is closed; a
    // null `before` throws reading `work`.
    let closed = matches!(
        read_prop(&before, "work")?,
        Some(w) if !w.is_null() && !is_undefined(w) &&
            w.get("status").and_then(Value::as_str) != Some("running")
    );
    if !closed {
        return Ok(false);
    }
    // `after.work?.status === 'running'`: reached only now, so a null `after` throws here too.
    let running = matches!(
        read_prop(&after, "work")?,
        Some(w) if !w.is_null() && !is_undefined(w) &&
            w.get("status").and_then(Value::as_str) == Some("running")
    );
    if !running {
        return Ok(false);
    }
    // `after.createdAt > before.createdAt`: strictly later (a missing time compares `false`).
    Ok(
        match (
            after.get("createdAt").and_then(as_number),
            before.get("createdAt").and_then(as_number),
        ) {
            (Some(a), Some(b)) => a > b,
            _ => false,
        },
    )
}

/// Port of `upsertChatMessage` (`src/shared/chatOrder.ts:14`).
pub fn upsert_chat_message(mut list: Vec<Value>, m: Value) -> Result<Vec<Value>, String> {
    // `list.findIndex((x) => x.id === m.id)`: the callback reads `x.id` then `m.id`, so a null
    // `m` or element throws reading `id`; an empty list runs no callback and so does not throw.
    let mut i = None;
    for (idx, x) in list.iter().enumerate() {
        match (read_prop(x, "id"), read_prop(&m, "id")) {
            (Ok(a), Ok(b)) if a == b => {
                i = Some(idx);
                break;
            }
            (Err(e), _) | (_, Err(e)) => return Err(e),
            // Different ids: keep scanning.
            _ => {}
        }
    }
    match i {
        // New message: append.
        None => {
            let mut out = list;
            out.push(m);
            Ok(out)
        }
        // Reopening a closed block drops it and appends; any other update replaces in place.
        Some(i) => {
            if reopens_work(list[i].clone(), m.clone())? {
                let mut out = Vec::with_capacity(list.len() + 1);
                out.extend_from_slice(&list[..i]);
                out.extend_from_slice(&list[i + 1..]);
                out.push(m);
                Ok(out)
            } else {
                list[i] = m;
                Ok(list)
            }
        }
    }
}
