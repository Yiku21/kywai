//! JS bindings for `src/shared/chatOrder.ts`: generated from the signatures in `port.rs` by rust-anything.
//! Regenerate with `rust-anything refresh` after changing them.

use napi_derive::napi;

pub mod js;
pub mod port;
pub mod wire;

#[allow(unused_imports)]
use serde_json::Value;
pub mod utf16;

fn panic_message(payload: &(dyn std::any::Any + Send)) -> String {
    payload
        .downcast_ref::<&str>()
        .map(|s| (*s).to_string())
        .or_else(|| payload.downcast_ref::<String>().cloned())
        .unwrap_or_else(|| "unknown panic".into())
}

#[allow(dead_code)]
fn run<T>(f: impl FnOnce() -> Result<T, String>) -> napi::Result<T> {
    match std::panic::catch_unwind(std::panic::AssertUnwindSafe(f)) {
        Ok(result) => result.map_err(napi::Error::from_reason),
        Err(payload) => Err(napi::Error::from_reason(format!(
            "Rust panic: {}",
            panic_message(&*payload)
        ))),
    }
}

/// `reopensWork`.
#[napi(js_name = "reopensWork")]
pub fn reopens_work(before: String, after: String) -> napi::Result<bool> {
    run(move || {
        let before = crate::js::from_json(&before)?;
        let after = crate::js::from_json(&after)?;
        let out = port::reopens_work(before, after)?;
        Ok(out)
    })
}

/// `upsertChatMessage`.
#[napi(js_name = "upsertChatMessage")]
pub fn upsert_chat_message(list: String, m: String) -> napi::Result<String> {
    run(move || {
        let list = crate::js::from_json(&list)?;
        let m = crate::js::from_json(&m)?;
        let out = port::upsert_chat_message(list, m)?;
        crate::js::to_json(&out)
    })
}

// ---- the binary wire ------------------------------------------------------------------------

type WireBuffers = (
    napi::bindgen_prelude::Uint8Array,
    napi::bindgen_prelude::Uint8Array,
    napi::bindgen_prelude::Uint32Array,
);

thread_local! {
    static WIRE: std::cell::RefCell<Option<WireBuffers>> = const { std::cell::RefCell::new(None) };
    static PENDING: std::cell::RefCell<Vec<u8>> = const { std::cell::RefCell::new(Vec::new()) };
    static SCRATCH: std::cell::RefCell<Vec<u8>> = const { std::cell::RefCell::new(Vec::new()) };
}

/// Registers the argument, result and argument-length buffers `index.cjs` uses.
#[napi(js_name = "rustAnythingWireInit")]
pub fn rust_anything_wire_init(
    input: napi::bindgen_prelude::Uint8Array,
    output: napi::bindgen_prelude::Uint8Array,
    len: napi::bindgen_prelude::Uint32Array,
) {
    WIRE.with(|w| *w.borrow_mut() = Some((input, output, len)));
}

/// Copies a result that did not fit into the (now larger) result buffer.
#[napi(js_name = "rustAnythingWireFlush")]
pub fn rust_anything_wire_flush() -> f64 {
    let bytes = PENDING.with(|p| std::mem::take(&mut *p.borrow_mut()));
    WIRE.with(|w| {
        let mut w = w.borrow_mut();
        let Some((_, output, _)) = w.as_mut() else {
            return -1.0;
        };
        // SAFETY: the call is synchronous; JS does not touch `output` until it returns.
        let out = unsafe { output.as_mut() };
        let n = bytes.len().min(out.len());
        out[..n].copy_from_slice(&bytes[..n]);
        n as f64
    })
}

/// Reads the argument bytes (`wLen[0]` of them), runs `f`, and writes its result; a negative
/// return is the size of a result that did not fit, kept for `rustAnythingWireFlush`.
fn wire_io(
    f: impl FnOnce(&mut wire::Reader, &mut wire::Writer) -> Result<(), String>,
) -> napi::Result<f64> {
    WIRE.with(|cell| {
        let mut guard = cell.borrow_mut();
        let Some((input, output, len)) = guard.as_mut() else {
            return Err(napi::Error::from_reason(
                "rust-anything: the wire buffers are not registered",
            ));
        };
        let len = (len.first().copied().unwrap_or(0) as usize).min(input.len());
        let mut w = wire::Writer(SCRATCH.with(|s| std::mem::take(&mut *s.borrow_mut())));
        w.0.clear();
        let result = run(|| f(&mut wire::Reader::new(&input[..len]), &mut w));
        let keep = |w: wire::Writer| SCRATCH.with(|s| *s.borrow_mut() = w.0);
        match result {
            // A result of another shape than the TS type: JS runs the call through JSON.
            Err(e) if e.reason.starts_with(wire::MISMATCH) => {
                keep(w);
                return Ok(f64::NAN);
            }
            Err(e) => {
                keep(w);
                let mut m = wire::Writer::default();
                m.string16(&e.reason);
                // SAFETY: the call is synchronous; JS does not touch `output` until it returns.
                let out = unsafe { output.as_mut() };
                if m.0.len() > out.len() {
                    return Err(e);
                }
                out[..m.0.len()].copy_from_slice(&m.0);
                return Ok(f64::INFINITY);
            }
            Ok(()) => {}
        }
        // SAFETY: the call is synchronous; JS does not touch `output` until it returns.
        let out = unsafe { output.as_mut() };
        let n = w.0.len();
        if n > out.len() {
            PENDING.with(|p| *p.borrow_mut() = w.0);
            return Ok(-(n as f64));
        }
        out[..n].copy_from_slice(&w.0);
        keep(w);
        Ok(n as f64)
    })
}

static S_REOPENS_WORK_0: wire::Schema = wire::Schema::Dyn;
static S_REOPENS_WORK_1: wire::Schema = wire::Schema::Dyn;

/// `reopensWork` over the binary wire.
#[napi(js_name = "reopensWorkWire")]
pub fn reopens_work_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let before: serde_json::Value = wire::read_value(r, &S_REOPENS_WORK_0)?;
        let after: serde_json::Value = wire::read_value(r, &S_REOPENS_WORK_1)?;
        let out = &port::reopens_work(before, after)?;
        w.bool(*out);
        Ok(())
    })
}

static S_UPSERT_CHAT_MESSAGE_0: wire::Schema = wire::Schema::List(&wire::Schema::Obj(&[
    ("id", wire::Schema::Str16),
    ("projectId", wire::Schema::Str16),
    ("runId", wire::Schema::OptJs(&wire::Schema::Str16)),
    ("clientMessageId", wire::Schema::OptJs(&wire::Schema::Str16)),
    ("author", wire::Schema::Dyn),
    ("text", wire::Schema::Str16),
    ("createdAt", wire::Schema::Num),
    (
        "attachments",
        wire::Schema::OptJs(&wire::Schema::List(&wire::Schema::Obj(&[
            ("id", wire::Schema::Str16),
            ("name", wire::Schema::Str16),
            ("relPath", wire::Schema::Str16),
            ("mime", wire::Schema::Str16),
            ("size", wire::Schema::Num),
            ("zip", wire::Schema::Dyn),
        ]))),
    ),
    (
        "taskIds",
        wire::Schema::OptJs(&wire::Schema::List(&wire::Schema::Str16)),
    ),
    (
        "permission",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("inboxId", wire::Schema::Str16),
            ("state", wire::Schema::Dyn),
            ("always", wire::Schema::OptJs(&wire::Schema::Bool)),
        ])),
    ),
    (
        "artifactIds",
        wire::Schema::OptJs(&wire::Schema::List(&wire::Schema::Str16)),
    ),
    ("streaming", wire::Schema::OptJs(&wire::Schema::Bool)),
    ("tone", wire::Schema::OptJs(&wire::Schema::Str16)),
    (
        "sharedFrom",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("nombre", wire::Schema::Str16),
            ("clave", wire::Schema::Str16),
            ("agente", wire::Schema::OptJs(&wire::Schema::Str16)),
        ])),
    ),
    ("sharedAsk", wire::Schema::OptJs(&wire::Schema::Str16)),
    ("lane", wire::Schema::OptJs(&wire::Schema::Str16)),
    ("next", wire::Schema::OptJs(&wire::Schema::Str16)),
    (
        "securityOffer",
        wire::Schema::OptJs(&wire::Schema::Obj(&[(
            "surfaces",
            wire::Schema::List(&wire::Schema::Str16),
        )])),
    ),
    (
        "videoNext",
        wire::Schema::OptJs(&wire::Schema::Obj(&[("attachmentId", wire::Schema::Str16)])),
    ),
    ("contract", wire::Schema::OptJs(&wire::Schema::Str16)),
    (
        "proposal",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("status", wire::Schema::Str16),
            ("tasks", wire::Schema::List(&wire::Schema::Dyn)),
            ("request", wire::Schema::Str16),
            (
                "attachmentIds",
                wire::Schema::OptJs(&wire::Schema::List(&wire::Schema::Str16)),
            ),
            ("contract", wire::Schema::OptJs(&wire::Schema::Str16)),
            (
                "memory",
                wire::Schema::OptJs(&wire::Schema::List(&wire::Schema::Dyn)),
            ),
            ("decidedAt", wire::Schema::OptJs(&wire::Schema::Num)),
        ])),
    ),
    (
        "work",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("taskId", wire::Schema::Str16),
            ("title", wire::Schema::Str16),
            ("status", wire::Schema::Str16),
            ("steps", wire::Schema::List(&wire::Schema::Dyn)),
            ("hidden", wire::Schema::OptJs(&wire::Schema::Num)),
            (
                "totals",
                wire::Schema::OptJs(&wire::Schema::Obj(&[
                    ("summary", wire::Schema::Dyn),
                    ("failed", wire::Schema::Dyn),
                    ("add", wire::Schema::Dyn),
                    ("del", wire::Schema::Dyn),
                ])),
            ),
            ("seq", wire::Schema::OptJs(&wire::Schema::Num)),
            ("by", wire::Schema::OptJs(&wire::Schema::Str16)),
        ])),
    ),
    ("rating", wire::Schema::OptJs(&wire::Schema::Str16)),
    (
        "routine",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("id", wire::Schema::Str16),
            ("name", wire::Schema::Str16),
        ])),
    ),
    (
        "launchedBy",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("agentId", wire::Schema::Str16),
            ("name", wire::Schema::Str16),
        ])),
    ),
    ("viaKywai", wire::Schema::OptJs(&wire::Schema::Bool)),
    (
        "routineProposal",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("status", wire::Schema::Str16),
            ("name", wire::Schema::Str16),
            ("request", wire::Schema::Str16),
            ("trigger", wire::Schema::Dyn),
            ("command", wire::Schema::Str16),
            ("routineId", wire::Schema::OptJs(&wire::Schema::Str16)),
            ("decidedAt", wire::Schema::OptJs(&wire::Schema::Num)),
        ])),
    ),
    (
        "templateProposal",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("status", wire::Schema::Str16),
            ("name", wire::Schema::Str16),
            ("prompt", wire::Schema::Str16),
            ("count", wire::Schema::Num),
            ("agentId", wire::Schema::OptJs(&wire::Schema::Str16)),
            ("agentName", wire::Schema::OptJs(&wire::Schema::Str16)),
            ("templateId", wire::Schema::OptJs(&wire::Schema::Str16)),
            ("command", wire::Schema::OptJs(&wire::Schema::Str16)),
            ("decidedAt", wire::Schema::OptJs(&wire::Schema::Num)),
        ])),
    ),
    (
        "skillProposal",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("status", wire::Schema::Str16),
            ("query", wire::Schema::Str16),
            ("items", wire::Schema::List(&wire::Schema::Dyn)),
            ("decidedAt", wire::Schema::OptJs(&wire::Schema::Num)),
        ])),
    ),
    (
        "connectGuide",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("items", wire::Schema::List(&wire::Schema::Dyn)),
            ("fix", wire::Schema::OptJs(&wire::Schema::Str16)),
            ("fixUrl", wire::Schema::OptJs(&wire::Schema::Str16)),
        ])),
    ),
    (
        "instagramPost",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("status", wire::Schema::Str16),
            ("video", wire::Schema::Str16),
            ("caption", wire::Schema::Str16),
            ("username", wire::Schema::OptJs(&wire::Schema::Str16)),
            ("permalink", wire::Schema::OptJs(&wire::Schema::Str16)),
            ("error", wire::Schema::OptJs(&wire::Schema::Str16)),
            ("auto", wire::Schema::OptJs(&wire::Schema::Bool)),
            ("trial", wire::Schema::OptJs(&wire::Schema::Bool)),
            ("cover", wire::Schema::OptJs(&wire::Schema::Str16)),
            (
                "covers",
                wire::Schema::OptJs(&wire::Schema::List(&wire::Schema::Dyn)),
            ),
            ("coverAtMs", wire::Schema::OptJs(&wire::Schema::Num)),
            ("decidedAt", wire::Schema::OptJs(&wire::Schema::Num)),
            ("scheduledFor", wire::Schema::OptJs(&wire::Schema::Num)),
            (
                "batch",
                wire::Schema::OptJs(&wire::Schema::Obj(&[
                    ("messageId", wire::Schema::Dyn),
                    ("n", wire::Schema::Dyn),
                    ("total", wire::Schema::Dyn),
                ])),
            ),
            ("secondLife", wire::Schema::OptJs(&wire::Schema::Bool)),
            ("traits", wire::Schema::Dyn),
        ])),
    ),
    (
        "reelBatch",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("status", wire::Schema::Str16),
            ("total", wire::Schema::Num),
            ("perDay", wire::Schema::Num),
            ("items", wire::Schema::List(&wire::Schema::Dyn)),
            ("failed", wire::Schema::OptJs(&wire::Schema::Num)),
            ("decidedAt", wire::Schema::OptJs(&wire::Schema::Num)),
        ])),
    ),
    (
        "reelMap",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("median", wire::Schema::Num),
            ("points", wire::Schema::List(&wire::Schema::Dyn)),
            ("lessons", wire::Schema::List(&wire::Schema::Str16)),
        ])),
    ),
    (
        "instagramReplies",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("status", wire::Schema::Str16),
            ("username", wire::Schema::OptJs(&wire::Schema::Str16)),
            ("items", wire::Schema::List(&wire::Schema::Dyn)),
        ])),
    ),
    (
        "tiktokPost",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("status", wire::Schema::Str16),
            ("scheduledFor", wire::Schema::OptJs(&wire::Schema::Num)),
            ("video", wire::Schema::Str16),
            ("caption", wire::Schema::Str16),
            ("name", wire::Schema::OptJs(&wire::Schema::Str16)),
            ("direct", wire::Schema::Bool),
            (
                "privacyOptions",
                wire::Schema::OptJs(&wire::Schema::List(&wire::Schema::Str16)),
            ),
            ("commentDisabled", wire::Schema::OptJs(&wire::Schema::Bool)),
            ("duetDisabled", wire::Schema::OptJs(&wire::Schema::Bool)),
            ("stitchDisabled", wire::Schema::OptJs(&wire::Schema::Bool)),
            ("maxSeconds", wire::Schema::OptJs(&wire::Schema::Num)),
            ("mode", wire::Schema::OptJs(&wire::Schema::Str16)),
            ("privacy", wire::Schema::OptJs(&wire::Schema::Str16)),
            ("postId", wire::Schema::OptJs(&wire::Schema::Str16)),
            ("error", wire::Schema::OptJs(&wire::Schema::Str16)),
            ("auto", wire::Schema::OptJs(&wire::Schema::Bool)),
            ("coverAtMs", wire::Schema::OptJs(&wire::Schema::Num)),
            ("decidedAt", wire::Schema::OptJs(&wire::Schema::Num)),
        ])),
    ),
    (
        "publicarPost",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("status", wire::Schema::Str16),
            ("video", wire::Schema::Str16),
            ("items", wire::Schema::List(&wire::Schema::Dyn)),
            ("decidedAt", wire::Schema::OptJs(&wire::Schema::Num)),
        ])),
    ),
    (
        "scriptReview",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("status", wire::Schema::Str16),
            ("title", wire::Schema::Str16),
            (
                "scenes",
                wire::Schema::List(&wire::Schema::Obj(&[
                    ("heading", wire::Schema::Dyn),
                    ("narration", wire::Schema::Dyn),
                ])),
            ),
            ("decidedAt", wire::Schema::OptJs(&wire::Schema::Num)),
        ])),
    ),
    (
        "graphicsReview",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("status", wire::Schema::Str16),
            ("title", wire::Schema::Str16),
            ("seconds", wire::Schema::Num),
            (
                "items",
                wire::Schema::List(&wire::Schema::Obj(&[
                    ("id", wire::Schema::Dyn),
                    ("text", wire::Schema::Dyn),
                    ("kind", wire::Schema::Dyn),
                    ("start", wire::Schema::Dyn),
                    ("duration", wire::Schema::Dyn),
                    ("on", wire::Schema::Dyn),
                ])),
            ),
            ("blurs", wire::Schema::Num),
            ("preview", wire::Schema::OptJs(&wire::Schema::Str16)),
            ("credits", wire::Schema::Num),
            ("decidedAt", wire::Schema::OptJs(&wire::Schema::Num)),
        ])),
    ),
    (
        "cineReview",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("status", wire::Schema::Str16),
            ("title", wire::Schema::Str16),
            ("format", wire::Schema::Str16),
            ("look", wire::Schema::Str16),
            ("idea", wire::Schema::OptJs(&wire::Schema::Str16)),
            (
                "shots",
                wire::Schema::List(&wire::Schema::Obj(&[
                    ("n", wire::Schema::Dyn),
                    ("seconds", wire::Schema::Dyn),
                    ("what", wire::Schema::Dyn),
                    ("speech", wire::Schema::Dyn),
                    ("image", wire::Schema::Dyn),
                    ("rev", wire::Schema::Dyn),
                ])),
            ),
            ("level", wire::Schema::OptJs(&wire::Schema::Str16)),
            (
                "credits",
                wire::Schema::OptJs(&wire::Schema::Obj(&[
                    ("images", wire::Schema::Num),
                    ("clips", wire::Schema::Num),
                    ("likely", wire::Schema::Num),
                    ("shotImage", wire::Schema::Num),
                    ("left", wire::Schema::OptJs(&wire::Schema::Num)),
                ])),
            ),
            (
                "usd",
                wire::Schema::OptJs(&wire::Schema::Obj(&[
                    ("clips", wire::Schema::Num),
                    ("likely", wire::Schema::Num),
                    ("shotImage", wire::Schema::Num),
                ])),
            ),
            ("redrawing", wire::Schema::OptJs(&wire::Schema::Num)),
            ("note", wire::Schema::OptJs(&wire::Schema::Str16)),
            ("video", wire::Schema::OptJs(&wire::Schema::Str16)),
            (
                "fallbacks",
                wire::Schema::OptJs(&wire::Schema::List(&wire::Schema::Num)),
            ),
            ("decidedAt", wire::Schema::OptJs(&wire::Schema::Num)),
        ])),
    ),
    (
        "direct",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("agentId", wire::Schema::Str16),
            ("name", wire::Schema::Str16),
        ])),
    ),
    (
        "hilos",
        wire::Schema::OptJs(&wire::Schema::List(&wire::Schema::Obj(&[
            ("conversationId", wire::Schema::Str16),
            ("sent", wire::Schema::OptJs(&wire::Schema::Bool)),
            ("done", wire::Schema::OptJs(&wire::Schema::Str16)),
        ]))),
    ),
    (
        "versions",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("current", wire::Schema::Num),
            ("others", wire::Schema::List(&wire::Schema::Dyn)),
        ])),
    ),
    (
        "replyTo",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("messageId", wire::Schema::Str16),
            ("agentId", wire::Schema::Str16),
            ("name", wire::Schema::Str16),
            ("excerpt", wire::Schema::Str16),
        ])),
    ),
    (
        "madeWith",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("engine", wire::Schema::Dyn),
            ("credits", wire::Schema::Num),
            ("prompt", wire::Schema::Str16),
            ("cloud", wire::Schema::Bool),
            (
                "ask",
                wire::Schema::OptJs(&wire::Schema::List(&wire::Schema::Dyn)),
            ),
        ])),
    ),
    (
        "template",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("id", wire::Schema::Str16),
            ("name", wire::Schema::Str16),
        ])),
    ),
    ("importedFrom", wire::Schema::OptJs(&wire::Schema::Str16)),
    ("voiceNote", wire::Schema::OptJs(&wire::Schema::Str16)),
    (
        "questions",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("items", wire::Schema::List(&wire::Schema::Dyn)),
            (
                "answered",
                wire::Schema::OptJs(&wire::Schema::Obj(&[
                    ("at", wire::Schema::Num),
                    ("answers", wire::Schema::List(&wire::Schema::Dyn)),
                ])),
            ),
        ])),
    ),
    (
        "recipe",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("name", wire::Schema::Str16),
            ("templateId", wire::Schema::OptJs(&wire::Schema::Str16)),
            ("steps", wire::Schema::List(&wire::Schema::Str16)),
            ("index", wire::Schema::Num),
            ("auto", wire::Schema::OptJs(&wire::Schema::Bool)),
        ])),
    ),
    (
        "liveTranscript",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("lines", wire::Schema::List(&wire::Schema::Dyn)),
            ("live", wire::Schema::OptJs(&wire::Schema::Bool)),
        ])),
    ),
]));
static S_UPSERT_CHAT_MESSAGE_1: wire::Schema = wire::Schema::Dyn;
static S_UPSERT_CHAT_MESSAGE_OUT: wire::Schema = wire::Schema::List(&wire::Schema::Obj(&[
    ("id", wire::Schema::Str16),
    ("projectId", wire::Schema::Str16),
    ("runId", wire::Schema::OptJs(&wire::Schema::Str16)),
    ("clientMessageId", wire::Schema::OptJs(&wire::Schema::Str16)),
    ("author", wire::Schema::Dyn),
    ("text", wire::Schema::Str16),
    ("createdAt", wire::Schema::Num),
    (
        "attachments",
        wire::Schema::OptJs(&wire::Schema::List(&wire::Schema::Obj(&[
            ("id", wire::Schema::Str16),
            ("name", wire::Schema::Str16),
            ("relPath", wire::Schema::Str16),
            ("mime", wire::Schema::Str16),
            ("size", wire::Schema::Num),
            ("zip", wire::Schema::Dyn),
        ]))),
    ),
    (
        "taskIds",
        wire::Schema::OptJs(&wire::Schema::List(&wire::Schema::Str16)),
    ),
    (
        "permission",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("inboxId", wire::Schema::Str16),
            ("state", wire::Schema::Dyn),
            ("always", wire::Schema::OptJs(&wire::Schema::Bool)),
        ])),
    ),
    (
        "artifactIds",
        wire::Schema::OptJs(&wire::Schema::List(&wire::Schema::Str16)),
    ),
    ("streaming", wire::Schema::OptJs(&wire::Schema::Bool)),
    ("tone", wire::Schema::OptJs(&wire::Schema::Str16)),
    (
        "sharedFrom",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("nombre", wire::Schema::Str16),
            ("clave", wire::Schema::Str16),
            ("agente", wire::Schema::OptJs(&wire::Schema::Str16)),
        ])),
    ),
    ("sharedAsk", wire::Schema::OptJs(&wire::Schema::Str16)),
    ("lane", wire::Schema::OptJs(&wire::Schema::Str16)),
    ("next", wire::Schema::OptJs(&wire::Schema::Str16)),
    (
        "securityOffer",
        wire::Schema::OptJs(&wire::Schema::Obj(&[(
            "surfaces",
            wire::Schema::List(&wire::Schema::Str16),
        )])),
    ),
    (
        "videoNext",
        wire::Schema::OptJs(&wire::Schema::Obj(&[("attachmentId", wire::Schema::Str16)])),
    ),
    ("contract", wire::Schema::OptJs(&wire::Schema::Str16)),
    (
        "proposal",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("status", wire::Schema::Str16),
            ("tasks", wire::Schema::List(&wire::Schema::Dyn)),
            ("request", wire::Schema::Str16),
            (
                "attachmentIds",
                wire::Schema::OptJs(&wire::Schema::List(&wire::Schema::Str16)),
            ),
            ("contract", wire::Schema::OptJs(&wire::Schema::Str16)),
            (
                "memory",
                wire::Schema::OptJs(&wire::Schema::List(&wire::Schema::Dyn)),
            ),
            ("decidedAt", wire::Schema::OptJs(&wire::Schema::Num)),
        ])),
    ),
    (
        "work",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("taskId", wire::Schema::Str16),
            ("title", wire::Schema::Str16),
            ("status", wire::Schema::Str16),
            ("steps", wire::Schema::List(&wire::Schema::Dyn)),
            ("hidden", wire::Schema::OptJs(&wire::Schema::Num)),
            (
                "totals",
                wire::Schema::OptJs(&wire::Schema::Obj(&[
                    ("summary", wire::Schema::Dyn),
                    ("failed", wire::Schema::Dyn),
                    ("add", wire::Schema::Dyn),
                    ("del", wire::Schema::Dyn),
                ])),
            ),
            ("seq", wire::Schema::OptJs(&wire::Schema::Num)),
            ("by", wire::Schema::OptJs(&wire::Schema::Str16)),
        ])),
    ),
    ("rating", wire::Schema::OptJs(&wire::Schema::Str16)),
    (
        "routine",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("id", wire::Schema::Str16),
            ("name", wire::Schema::Str16),
        ])),
    ),
    (
        "launchedBy",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("agentId", wire::Schema::Str16),
            ("name", wire::Schema::Str16),
        ])),
    ),
    ("viaKywai", wire::Schema::OptJs(&wire::Schema::Bool)),
    (
        "routineProposal",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("status", wire::Schema::Str16),
            ("name", wire::Schema::Str16),
            ("request", wire::Schema::Str16),
            ("trigger", wire::Schema::Dyn),
            ("command", wire::Schema::Str16),
            ("routineId", wire::Schema::OptJs(&wire::Schema::Str16)),
            ("decidedAt", wire::Schema::OptJs(&wire::Schema::Num)),
        ])),
    ),
    (
        "templateProposal",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("status", wire::Schema::Str16),
            ("name", wire::Schema::Str16),
            ("prompt", wire::Schema::Str16),
            ("count", wire::Schema::Num),
            ("agentId", wire::Schema::OptJs(&wire::Schema::Str16)),
            ("agentName", wire::Schema::OptJs(&wire::Schema::Str16)),
            ("templateId", wire::Schema::OptJs(&wire::Schema::Str16)),
            ("command", wire::Schema::OptJs(&wire::Schema::Str16)),
            ("decidedAt", wire::Schema::OptJs(&wire::Schema::Num)),
        ])),
    ),
    (
        "skillProposal",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("status", wire::Schema::Str16),
            ("query", wire::Schema::Str16),
            ("items", wire::Schema::List(&wire::Schema::Dyn)),
            ("decidedAt", wire::Schema::OptJs(&wire::Schema::Num)),
        ])),
    ),
    (
        "connectGuide",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("items", wire::Schema::List(&wire::Schema::Dyn)),
            ("fix", wire::Schema::OptJs(&wire::Schema::Str16)),
            ("fixUrl", wire::Schema::OptJs(&wire::Schema::Str16)),
        ])),
    ),
    (
        "instagramPost",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("status", wire::Schema::Str16),
            ("video", wire::Schema::Str16),
            ("caption", wire::Schema::Str16),
            ("username", wire::Schema::OptJs(&wire::Schema::Str16)),
            ("permalink", wire::Schema::OptJs(&wire::Schema::Str16)),
            ("error", wire::Schema::OptJs(&wire::Schema::Str16)),
            ("auto", wire::Schema::OptJs(&wire::Schema::Bool)),
            ("trial", wire::Schema::OptJs(&wire::Schema::Bool)),
            ("cover", wire::Schema::OptJs(&wire::Schema::Str16)),
            (
                "covers",
                wire::Schema::OptJs(&wire::Schema::List(&wire::Schema::Dyn)),
            ),
            ("coverAtMs", wire::Schema::OptJs(&wire::Schema::Num)),
            ("decidedAt", wire::Schema::OptJs(&wire::Schema::Num)),
            ("scheduledFor", wire::Schema::OptJs(&wire::Schema::Num)),
            (
                "batch",
                wire::Schema::OptJs(&wire::Schema::Obj(&[
                    ("messageId", wire::Schema::Dyn),
                    ("n", wire::Schema::Dyn),
                    ("total", wire::Schema::Dyn),
                ])),
            ),
            ("secondLife", wire::Schema::OptJs(&wire::Schema::Bool)),
            ("traits", wire::Schema::Dyn),
        ])),
    ),
    (
        "reelBatch",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("status", wire::Schema::Str16),
            ("total", wire::Schema::Num),
            ("perDay", wire::Schema::Num),
            ("items", wire::Schema::List(&wire::Schema::Dyn)),
            ("failed", wire::Schema::OptJs(&wire::Schema::Num)),
            ("decidedAt", wire::Schema::OptJs(&wire::Schema::Num)),
        ])),
    ),
    (
        "reelMap",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("median", wire::Schema::Num),
            ("points", wire::Schema::List(&wire::Schema::Dyn)),
            ("lessons", wire::Schema::List(&wire::Schema::Str16)),
        ])),
    ),
    (
        "instagramReplies",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("status", wire::Schema::Str16),
            ("username", wire::Schema::OptJs(&wire::Schema::Str16)),
            ("items", wire::Schema::List(&wire::Schema::Dyn)),
        ])),
    ),
    (
        "tiktokPost",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("status", wire::Schema::Str16),
            ("scheduledFor", wire::Schema::OptJs(&wire::Schema::Num)),
            ("video", wire::Schema::Str16),
            ("caption", wire::Schema::Str16),
            ("name", wire::Schema::OptJs(&wire::Schema::Str16)),
            ("direct", wire::Schema::Bool),
            (
                "privacyOptions",
                wire::Schema::OptJs(&wire::Schema::List(&wire::Schema::Str16)),
            ),
            ("commentDisabled", wire::Schema::OptJs(&wire::Schema::Bool)),
            ("duetDisabled", wire::Schema::OptJs(&wire::Schema::Bool)),
            ("stitchDisabled", wire::Schema::OptJs(&wire::Schema::Bool)),
            ("maxSeconds", wire::Schema::OptJs(&wire::Schema::Num)),
            ("mode", wire::Schema::OptJs(&wire::Schema::Str16)),
            ("privacy", wire::Schema::OptJs(&wire::Schema::Str16)),
            ("postId", wire::Schema::OptJs(&wire::Schema::Str16)),
            ("error", wire::Schema::OptJs(&wire::Schema::Str16)),
            ("auto", wire::Schema::OptJs(&wire::Schema::Bool)),
            ("coverAtMs", wire::Schema::OptJs(&wire::Schema::Num)),
            ("decidedAt", wire::Schema::OptJs(&wire::Schema::Num)),
        ])),
    ),
    (
        "publicarPost",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("status", wire::Schema::Str16),
            ("video", wire::Schema::Str16),
            ("items", wire::Schema::List(&wire::Schema::Dyn)),
            ("decidedAt", wire::Schema::OptJs(&wire::Schema::Num)),
        ])),
    ),
    (
        "scriptReview",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("status", wire::Schema::Str16),
            ("title", wire::Schema::Str16),
            (
                "scenes",
                wire::Schema::List(&wire::Schema::Obj(&[
                    ("heading", wire::Schema::Dyn),
                    ("narration", wire::Schema::Dyn),
                ])),
            ),
            ("decidedAt", wire::Schema::OptJs(&wire::Schema::Num)),
        ])),
    ),
    (
        "graphicsReview",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("status", wire::Schema::Str16),
            ("title", wire::Schema::Str16),
            ("seconds", wire::Schema::Num),
            (
                "items",
                wire::Schema::List(&wire::Schema::Obj(&[
                    ("id", wire::Schema::Dyn),
                    ("text", wire::Schema::Dyn),
                    ("kind", wire::Schema::Dyn),
                    ("start", wire::Schema::Dyn),
                    ("duration", wire::Schema::Dyn),
                    ("on", wire::Schema::Dyn),
                ])),
            ),
            ("blurs", wire::Schema::Num),
            ("preview", wire::Schema::OptJs(&wire::Schema::Str16)),
            ("credits", wire::Schema::Num),
            ("decidedAt", wire::Schema::OptJs(&wire::Schema::Num)),
        ])),
    ),
    (
        "cineReview",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("status", wire::Schema::Str16),
            ("title", wire::Schema::Str16),
            ("format", wire::Schema::Str16),
            ("look", wire::Schema::Str16),
            ("idea", wire::Schema::OptJs(&wire::Schema::Str16)),
            (
                "shots",
                wire::Schema::List(&wire::Schema::Obj(&[
                    ("n", wire::Schema::Dyn),
                    ("seconds", wire::Schema::Dyn),
                    ("what", wire::Schema::Dyn),
                    ("speech", wire::Schema::Dyn),
                    ("image", wire::Schema::Dyn),
                    ("rev", wire::Schema::Dyn),
                ])),
            ),
            ("level", wire::Schema::OptJs(&wire::Schema::Str16)),
            (
                "credits",
                wire::Schema::OptJs(&wire::Schema::Obj(&[
                    ("images", wire::Schema::Num),
                    ("clips", wire::Schema::Num),
                    ("likely", wire::Schema::Num),
                    ("shotImage", wire::Schema::Num),
                    ("left", wire::Schema::OptJs(&wire::Schema::Num)),
                ])),
            ),
            (
                "usd",
                wire::Schema::OptJs(&wire::Schema::Obj(&[
                    ("clips", wire::Schema::Num),
                    ("likely", wire::Schema::Num),
                    ("shotImage", wire::Schema::Num),
                ])),
            ),
            ("redrawing", wire::Schema::OptJs(&wire::Schema::Num)),
            ("note", wire::Schema::OptJs(&wire::Schema::Str16)),
            ("video", wire::Schema::OptJs(&wire::Schema::Str16)),
            (
                "fallbacks",
                wire::Schema::OptJs(&wire::Schema::List(&wire::Schema::Num)),
            ),
            ("decidedAt", wire::Schema::OptJs(&wire::Schema::Num)),
        ])),
    ),
    (
        "direct",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("agentId", wire::Schema::Str16),
            ("name", wire::Schema::Str16),
        ])),
    ),
    (
        "hilos",
        wire::Schema::OptJs(&wire::Schema::List(&wire::Schema::Obj(&[
            ("conversationId", wire::Schema::Str16),
            ("sent", wire::Schema::OptJs(&wire::Schema::Bool)),
            ("done", wire::Schema::OptJs(&wire::Schema::Str16)),
        ]))),
    ),
    (
        "versions",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("current", wire::Schema::Num),
            ("others", wire::Schema::List(&wire::Schema::Dyn)),
        ])),
    ),
    (
        "replyTo",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("messageId", wire::Schema::Str16),
            ("agentId", wire::Schema::Str16),
            ("name", wire::Schema::Str16),
            ("excerpt", wire::Schema::Str16),
        ])),
    ),
    (
        "madeWith",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("engine", wire::Schema::Dyn),
            ("credits", wire::Schema::Num),
            ("prompt", wire::Schema::Str16),
            ("cloud", wire::Schema::Bool),
            (
                "ask",
                wire::Schema::OptJs(&wire::Schema::List(&wire::Schema::Dyn)),
            ),
        ])),
    ),
    (
        "template",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("id", wire::Schema::Str16),
            ("name", wire::Schema::Str16),
        ])),
    ),
    ("importedFrom", wire::Schema::OptJs(&wire::Schema::Str16)),
    ("voiceNote", wire::Schema::OptJs(&wire::Schema::Str16)),
    (
        "questions",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("items", wire::Schema::List(&wire::Schema::Dyn)),
            (
                "answered",
                wire::Schema::OptJs(&wire::Schema::Obj(&[
                    ("at", wire::Schema::Num),
                    ("answers", wire::Schema::List(&wire::Schema::Dyn)),
                ])),
            ),
        ])),
    ),
    (
        "recipe",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("name", wire::Schema::Str16),
            ("templateId", wire::Schema::OptJs(&wire::Schema::Str16)),
            ("steps", wire::Schema::List(&wire::Schema::Str16)),
            ("index", wire::Schema::Num),
            ("auto", wire::Schema::OptJs(&wire::Schema::Bool)),
        ])),
    ),
    (
        "liveTranscript",
        wire::Schema::OptJs(&wire::Schema::Obj(&[
            ("lines", wire::Schema::List(&wire::Schema::Dyn)),
            ("live", wire::Schema::OptJs(&wire::Schema::Bool)),
        ])),
    ),
]));

/// `upsertChatMessage` over the binary wire.
#[napi(js_name = "upsertChatMessageWire")]
pub fn upsert_chat_message_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let list: Vec<serde_json::Value> =
            r.list(|r| wire::read_value(r, S_UPSERT_CHAT_MESSAGE_0.inner()))?;
        let m: serde_json::Value = wire::read_value(r, &S_UPSERT_CHAT_MESSAGE_1)?;
        let out = &port::upsert_chat_message(list, m)?;
        w.tag(1);
        w.count(out.len());
        for x0 in out.iter() {
            wire::write_value(w, x0, S_UPSERT_CHAT_MESSAGE_OUT.inner())?;
        }
        Ok(())
    })
}
