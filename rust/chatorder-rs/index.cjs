// Loads the native module built by `rust-anything build`.
const native = require('./chatorder_rs.node')

// Structured values cross as JSON text. JSON has no `undefined`, NaN, -0, bigint, Date, Map, Set
// or bytes, and Rust strings no lone surrogates: those travel as one-key marker objects
// (`{"$undefined": true}`, `{"$num": "NaN"}`, `{"$map": [[k, v]]}`, `{"$bytes": [...]}`, ...),
// the same markers recordings use.
const replacer = function (k, v) {
  const raw = this[k]
  if (raw instanceof Date) return { $date: Number.isNaN(raw.getTime()) ? 'Invalid' : raw.toISOString() }
  if (typeof Buffer !== 'undefined' && Buffer.isBuffer(raw)) return { $buffer: Array.from(raw) }
  if (raw instanceof Uint8Array) return { $bytes: Array.from(raw) }
  if (raw instanceof Map) return { $map: [...raw] }
  if (raw instanceof Set) return { $set: [...raw] }
  return v === undefined ? { $undefined: true }
    : typeof v === 'bigint' ? { $bigint: String(v) }
    : typeof v === 'number' ? (Number.isFinite(v) && !Object.is(v, -0) ? v : { $num: Object.is(v, -0) ? '-0' : String(v) })
    : typeof v === 'string' && !v.isWellFormed() ? { $utf16: Array.from({ length: v.length }, (_, i) => v.charCodeAt(i)) }
    : v
}
const encode = v => JSON.stringify(v, replacer)
const single = (v, key) => Object.keys(v).length === 1 && key in v
const revive = v => Array.isArray(v) ? v.map(revive)
  : v !== null && typeof v === 'object'
    ? (single(v, '$undefined') ? undefined
      : single(v, '$utf16') ? fromUnits(v.$utf16)
      : single(v, '$num') ? Number(v.$num)
      : single(v, '$bigint') ? BigInt(v.$bigint)
      : single(v, '$date') ? new Date(v.$date)
      : single(v, '$bytes') ? Uint8Array.from(v.$bytes)
      : single(v, '$buffer') ? Buffer.from(v.$buffer)
      : single(v, '$map') ? new Map(v.$map.map(([k, x]) => [revive(k), revive(x)]))
      : single(v, '$set') ? new Set(v.$set.map(revive))
      : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, revive(x)])))
    : v
// Most results carry no marker: skip the walk unless the text has one.
const decode = text => {
  const value = JSON.parse(text)
  return text.includes('"$') ? revive(value) : value
}
const fromUnits = (units) => {
  let out = ''
  for (let i = 0; i < units.length; i += 8192)
    out += String.fromCharCode.apply(null, Array.prototype.slice.call(units, i, i + 8192))
  return out
}

module.exports = { ...native }
const specs = {
  reopensWork: [[1, 1], 'raw', false],
  upsertChatMessage: [[1, 1], 'json', false],
}
const classes = {

}
const convert = result => result === 'json' ? decode : result === 'units' ? fromUnits : x => x
// An omitted structured argument is `undefined`, not a missing value.
const prepare = (a, structured) => Array.from({ length: Math.max(a.length, structured.length) }, (_, i) => structured[i] ? encode(a[i]) : a[i])
// Functions: [structured arguments, result kind, async].
for (const [name, [structured, result, isAsync]] of Object.entries(specs)) {
  const call = native[name]
  const out = convert(result)
  module.exports[name] = isAsync
    ? async (...a) => out(await call(...prepare(a, structured)))
    : (...a) => out(call(...prepare(a, structured)))
}
// Classes: a JS class around the native one, converting arguments and results.
const INNER = Symbol('native')
for (const [name, [ctor, methods]] of Object.entries(classes)) {
  const Native = native[name]
  const Wrapped = { [name]: class { constructor(...a) { this[INNER] = new Native(...prepare(a, ctor)) } } }[name]
  for (const [method, [structured, result]] of Object.entries(methods)) {
    const out = convert(result)
    Wrapped.prototype[method] = function (...a) { return out(this[INNER][method](...prepare(a, structured))) }
  }
  module.exports[name] = Wrapped
}

// The binary wire (see rust-anything's `wire.rs`): arguments are written into `wIn`, results read
// from `wOut`; both are registered with the native module once.
let wIn = new Uint8Array(1 << 16), wOut = new Uint8Array(1 << 16)
// Its own ArrayBuffer: Bun (JavaScriptCore) may relocate a small typed array whose `.buffer`
// nobody read, and Rust then reads a length of 0 and reports `wire data ended early`.
const wLen = new Uint32Array(new ArrayBuffer(4))
let iv = new DataView(wIn.buffer), ov = new DataView(wOut.buffer), at = 0, p = 0
native.rustAnythingWireInit(wIn, wOut, wLen)
const regrow = () => native.rustAnythingWireInit(wIn, wOut, wLen)
// Runs a wire function; a result larger than `wOut` is fetched once `wOut` has grown.
const wireCall = fn => {
  wLen[0] = at
  const n = fn()
  if (Number.isNaN(n)) return false
  if (n === Infinity) {
    p = 0
    throw new Error(rStr())
  }
  if (n < 0) {
    wOut = new Uint8Array(Math.max(wOut.length * 2, -n))
    ov = new DataView(wOut.buffer)
    native.rustAnythingWireInit(wIn, wOut, wLen)
    native.rustAnythingWireFlush()
  }
  p = 0
  return true
}

const need = n => {
  if (at + n <= wIn.length) return
  const grown = new Uint8Array(Math.max(wIn.length * 2, at + n))
  grown.set(wIn)
  wIn = grown
  iv = new DataView(wIn.buffer)
  regrow()
}
const wU8 = v => { need(1); iv.setUint8(at++, v) }
const wU32 = v => { need(4); iv.setUint32(at, v, true); at += 4 }
const wF64 = v => { need(8); iv.setFloat64(at, v, true); at += 8 }
const wUnits = s => {
  need(4 + 2 * s.length)
  iv.setUint32(at, s.length, true)
  at += 4
  for (let i = 0; i < s.length; i++) { iv.setUint16(at, s.charCodeAt(i), true); at += 2 }
}
const wStr = s => { wU8(4); wUnits(s) }
const wDyn = v => {
  switch (typeof v) {
    case 'undefined': wU8(0); return true
    case 'boolean': wU8(v ? 3 : 2); return true
    case 'number': wU8(4); wF64(v); return true
    case 'string': wU8(5); wUnits(v); return true
    case 'object':
      if (v === null) { wU8(1); return true }
      if (Array.isArray(v)) {
        wU8(6); wU32(v.length)
        for (let i = 0; i < v.length; i++) if (!wDyn(v[i])) return false
        return true
      }
      if (Object.getPrototypeOf(v) !== Object.prototype && Object.getPrototypeOf(v) !== null) return false
      {
        const keys = Object.keys(v)
        wU8(7); wU32(keys.length)
        for (const k of keys) { wUnits(k); if (!wDyn(v[k])) return false }
        return true
      }
  }
  return false
}
const rU8 = () => ov.getUint8(p++)
const rU32 = () => { const v = ov.getUint32(p, true); p += 4; return v }
const rF64 = () => { const v = ov.getFloat64(p, true); p += 8; return v }
// ignoreBOM: a leading U+FEFF is part of the string, not a byte-order mark.
const utf16 = new TextDecoder('utf-16le', { ignoreBOM: true })
const rUnits = (wellFormed) => {
  const n = rU32()
  let s
  if (n > 24 && wellFormed) s = utf16.decode(wOut.subarray(p, p + 2 * n))
  else {
    s = ''
    for (let i = 0; i < n; i++) s += String.fromCharCode(ov.getUint16(p + 2 * i, true))
  }
  p += 2 * n
  return s
}
// Tag 1: a string from Rust (well-formed); 4: raw code units, lone surrogates included.
const rStr = () => rUnits(rU8() === 1)
const rDyn = () => {
  switch (rU8()) {
    case 0: return undefined
    case 1: return null
    case 2: return false
    case 3: return true
    case 4: return rF64()
    case 5: return rUnits(false)
    case 6: { const n = rU32(); const a = new Array(n); for (let i = 0; i < n; i++) a[i] = rDyn(); return a }
    case 7: { const n = rU32(); const o = {}; for (let i = 0; i < n; i++) { const k = rUnits(false); o[k] = rDyn() } return o }
  }
}

// `reopensWork`: binary wire; the JSON version handles inputs of other shapes.
{
const json = module.exports.reopensWork
const call = native.reopensWorkWire
const encode = (a0, a1) => {
at = 0
if (!wDyn(a0)) return false
if (!wDyn(a1)) return false
return true
}
const decode = () => {
let t
t = rU8() === 1
return t
}
module.exports.reopensWork = function reopensWork (a0, a1) {
  try {
    if (arguments.length <= 2 && encode(a0, a1) && wireCall(call)) return decode()
    return json(...arguments)
  } catch (e) {
    throw jsError(e)
  }
}
}

// `upsertChatMessage`: binary wire; the JSON version handles inputs of other shapes.
{
const json = module.exports.upsertChatMessage
const call = native.upsertChatMessageWire
const encode = (a0, a1) => {
at = 0
if (!Array.isArray(a0)) return false
wU8(1)
wU32(a0.length)
for (let i0 = 0; i0 < a0.length; i0++) {
const v0 = a0[i0]
if (v0 === null || typeof v0 !== 'object' || Array.isArray(v0)) return false
{
const at1 = at
wU8(0)
let n1 = 0, r1 = 0
for (const k1 in v0) {
switch (k1) {
case "id": {
wU8(0)
r1++
const f1 = v0[k1]
if (typeof f1 !== 'string') return false
wStr(f1)
break
}
case "projectId": {
wU8(1)
r1++
const f1 = v0[k1]
if (typeof f1 !== 'string') return false
wStr(f1)
break
}
case "runId": {
wU8(2)
const f1 = v0[k1]
if (f1 === undefined) {
wU8(0)
} else if (f1 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f1 !== 'string') return false
wStr(f1)
}
break
}
case "clientMessageId": {
wU8(3)
const f1 = v0[k1]
if (f1 === undefined) {
wU8(0)
} else if (f1 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f1 !== 'string') return false
wStr(f1)
}
break
}
case "author": {
wU8(4)
const f1 = v0[k1]
if (!wDyn(f1)) return false
break
}
case "text": {
wU8(5)
r1++
const f1 = v0[k1]
if (typeof f1 !== 'string') return false
wStr(f1)
break
}
case "createdAt": {
wU8(6)
r1++
const f1 = v0[k1]
if (typeof f1 !== 'number') return false
wF64(f1)
break
}
case "attachments": {
wU8(7)
const f1 = v0[k1]
if (f1 === undefined) {
wU8(0)
} else if (f1 === null) {
return false
wU8(2)
} else {
wU8(1)
if (!Array.isArray(f1)) return false
wU8(1)
wU32(f1.length)
for (let i2 = 0; i2 < f1.length; i2++) {
const v2 = f1[i2]
if (v2 === null || typeof v2 !== 'object' || Array.isArray(v2)) return false
{
const at3 = at
wU8(0)
let n3 = 0, r3 = 0
for (const k3 in v2) {
switch (k3) {
case "id": {
wU8(0)
r3++
const f3 = v2[k3]
if (typeof f3 !== 'string') return false
wStr(f3)
break
}
case "name": {
wU8(1)
r3++
const f3 = v2[k3]
if (typeof f3 !== 'string') return false
wStr(f3)
break
}
case "relPath": {
wU8(2)
r3++
const f3 = v2[k3]
if (typeof f3 !== 'string') return false
wStr(f3)
break
}
case "mime": {
wU8(3)
r3++
const f3 = v2[k3]
if (typeof f3 !== 'string') return false
wStr(f3)
break
}
case "size": {
wU8(4)
r3++
const f3 = v2[k3]
if (typeof f3 !== 'number') return false
wF64(f3)
break
}
case "zip": {
wU8(5)
const f3 = v2[k3]
if (!wDyn(f3)) return false
break
}
default: return false
}
if (++n3 > 255) return false
}
if (r3 !== 5) return false
iv.setUint8(at3, n3)
}
}
}
break
}
case "taskIds": {
wU8(8)
const f1 = v0[k1]
if (f1 === undefined) {
wU8(0)
} else if (f1 === null) {
return false
wU8(2)
} else {
wU8(1)
if (!Array.isArray(f1)) return false
wU8(1)
wU32(f1.length)
for (let i2 = 0; i2 < f1.length; i2++) {
const v2 = f1[i2]
if (typeof v2 !== 'string') return false
wStr(v2)
}
}
break
}
case "permission": {
wU8(9)
const f1 = v0[k1]
if (f1 === undefined) {
wU8(0)
} else if (f1 === null) {
return false
wU8(2)
} else {
wU8(1)
if (f1 === null || typeof f1 !== 'object' || Array.isArray(f1)) return false
{
const at2 = at
wU8(0)
let n2 = 0, r2 = 0
for (const k2 in f1) {
switch (k2) {
case "inboxId": {
wU8(0)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
case "state": {
wU8(1)
const f2 = f1[k2]
if (!wDyn(f2)) return false
break
}
case "always": {
wU8(2)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'boolean') return false
wU8(f2 ? 1 : 0)
}
break
}
default: return false
}
if (++n2 > 255) return false
}
if (r2 !== 1) return false
iv.setUint8(at2, n2)
}
}
break
}
case "artifactIds": {
wU8(10)
const f1 = v0[k1]
if (f1 === undefined) {
wU8(0)
} else if (f1 === null) {
return false
wU8(2)
} else {
wU8(1)
if (!Array.isArray(f1)) return false
wU8(1)
wU32(f1.length)
for (let i2 = 0; i2 < f1.length; i2++) {
const v2 = f1[i2]
if (typeof v2 !== 'string') return false
wStr(v2)
}
}
break
}
case "streaming": {
wU8(11)
const f1 = v0[k1]
if (f1 === undefined) {
wU8(0)
} else if (f1 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f1 !== 'boolean') return false
wU8(f1 ? 1 : 0)
}
break
}
case "tone": {
wU8(12)
const f1 = v0[k1]
if (f1 === undefined) {
wU8(0)
} else if (f1 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f1 !== 'string') return false
wStr(f1)
}
break
}
case "sharedFrom": {
wU8(13)
const f1 = v0[k1]
if (f1 === undefined) {
wU8(0)
} else if (f1 === null) {
return false
wU8(2)
} else {
wU8(1)
if (f1 === null || typeof f1 !== 'object' || Array.isArray(f1)) return false
{
const at2 = at
wU8(0)
let n2 = 0, r2 = 0
for (const k2 in f1) {
switch (k2) {
case "nombre": {
wU8(0)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
case "clave": {
wU8(1)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
case "agente": {
wU8(2)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'string') return false
wStr(f2)
}
break
}
default: return false
}
if (++n2 > 255) return false
}
if (r2 !== 2) return false
iv.setUint8(at2, n2)
}
}
break
}
case "sharedAsk": {
wU8(14)
const f1 = v0[k1]
if (f1 === undefined) {
wU8(0)
} else if (f1 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f1 !== 'string') return false
wStr(f1)
}
break
}
case "lane": {
wU8(15)
const f1 = v0[k1]
if (f1 === undefined) {
wU8(0)
} else if (f1 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f1 !== 'string') return false
wStr(f1)
}
break
}
case "next": {
wU8(16)
const f1 = v0[k1]
if (f1 === undefined) {
wU8(0)
} else if (f1 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f1 !== 'string') return false
wStr(f1)
}
break
}
case "securityOffer": {
wU8(17)
const f1 = v0[k1]
if (f1 === undefined) {
wU8(0)
} else if (f1 === null) {
return false
wU8(2)
} else {
wU8(1)
if (f1 === null || typeof f1 !== 'object' || Array.isArray(f1)) return false
{
const at2 = at
wU8(0)
let n2 = 0, r2 = 0
for (const k2 in f1) {
switch (k2) {
case "surfaces": {
wU8(0)
r2++
const f2 = f1[k2]
if (!Array.isArray(f2)) return false
wU8(1)
wU32(f2.length)
for (let i3 = 0; i3 < f2.length; i3++) {
const v3 = f2[i3]
if (typeof v3 !== 'string') return false
wStr(v3)
}
break
}
default: return false
}
if (++n2 > 255) return false
}
if (r2 !== 1) return false
iv.setUint8(at2, n2)
}
}
break
}
case "videoNext": {
wU8(18)
const f1 = v0[k1]
if (f1 === undefined) {
wU8(0)
} else if (f1 === null) {
return false
wU8(2)
} else {
wU8(1)
if (f1 === null || typeof f1 !== 'object' || Array.isArray(f1)) return false
{
const at2 = at
wU8(0)
let n2 = 0, r2 = 0
for (const k2 in f1) {
switch (k2) {
case "attachmentId": {
wU8(0)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
default: return false
}
if (++n2 > 255) return false
}
if (r2 !== 1) return false
iv.setUint8(at2, n2)
}
}
break
}
case "contract": {
wU8(19)
const f1 = v0[k1]
if (f1 === undefined) {
wU8(0)
} else if (f1 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f1 !== 'string') return false
wStr(f1)
}
break
}
case "proposal": {
wU8(20)
const f1 = v0[k1]
if (f1 === undefined) {
wU8(0)
} else if (f1 === null) {
return false
wU8(2)
} else {
wU8(1)
if (f1 === null || typeof f1 !== 'object' || Array.isArray(f1)) return false
{
const at2 = at
wU8(0)
let n2 = 0, r2 = 0
for (const k2 in f1) {
switch (k2) {
case "status": {
wU8(0)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
case "tasks": {
wU8(1)
r2++
const f2 = f1[k2]
if (!Array.isArray(f2)) return false
wU8(1)
wU32(f2.length)
for (let i3 = 0; i3 < f2.length; i3++) {
const v3 = f2[i3]
if (!wDyn(v3)) return false
}
break
}
case "request": {
wU8(2)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
case "attachmentIds": {
wU8(3)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (!Array.isArray(f2)) return false
wU8(1)
wU32(f2.length)
for (let i3 = 0; i3 < f2.length; i3++) {
const v3 = f2[i3]
if (typeof v3 !== 'string') return false
wStr(v3)
}
}
break
}
case "contract": {
wU8(4)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'string') return false
wStr(f2)
}
break
}
case "memory": {
wU8(5)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (!Array.isArray(f2)) return false
wU8(1)
wU32(f2.length)
for (let i3 = 0; i3 < f2.length; i3++) {
const v3 = f2[i3]
if (!wDyn(v3)) return false
}
}
break
}
case "decidedAt": {
wU8(6)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'number') return false
wF64(f2)
}
break
}
default: return false
}
if (++n2 > 255) return false
}
if (r2 !== 3) return false
iv.setUint8(at2, n2)
}
}
break
}
case "work": {
wU8(21)
const f1 = v0[k1]
if (f1 === undefined) {
wU8(0)
} else if (f1 === null) {
return false
wU8(2)
} else {
wU8(1)
if (f1 === null || typeof f1 !== 'object' || Array.isArray(f1)) return false
{
const at2 = at
wU8(0)
let n2 = 0, r2 = 0
for (const k2 in f1) {
switch (k2) {
case "taskId": {
wU8(0)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
case "title": {
wU8(1)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
case "status": {
wU8(2)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
case "steps": {
wU8(3)
r2++
const f2 = f1[k2]
if (!Array.isArray(f2)) return false
wU8(1)
wU32(f2.length)
for (let i3 = 0; i3 < f2.length; i3++) {
const v3 = f2[i3]
if (!wDyn(v3)) return false
}
break
}
case "hidden": {
wU8(4)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'number') return false
wF64(f2)
}
break
}
case "totals": {
wU8(5)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (f2 === null || typeof f2 !== 'object' || Array.isArray(f2)) return false
{
const at3 = at
wU8(0)
let n3 = 0, r3 = 0
for (const k3 in f2) {
switch (k3) {
case "summary": {
wU8(0)
const f3 = f2[k3]
if (!wDyn(f3)) return false
break
}
case "failed": {
wU8(1)
const f3 = f2[k3]
if (!wDyn(f3)) return false
break
}
case "add": {
wU8(2)
const f3 = f2[k3]
if (!wDyn(f3)) return false
break
}
case "del": {
wU8(3)
const f3 = f2[k3]
if (!wDyn(f3)) return false
break
}
default: return false
}
if (++n3 > 255) return false
}
if (r3 !== 0) return false
iv.setUint8(at3, n3)
}
}
break
}
case "seq": {
wU8(6)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'number') return false
wF64(f2)
}
break
}
case "by": {
wU8(7)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'string') return false
wStr(f2)
}
break
}
default: return false
}
if (++n2 > 255) return false
}
if (r2 !== 4) return false
iv.setUint8(at2, n2)
}
}
break
}
case "rating": {
wU8(22)
const f1 = v0[k1]
if (f1 === undefined) {
wU8(0)
} else if (f1 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f1 !== 'string') return false
wStr(f1)
}
break
}
case "routine": {
wU8(23)
const f1 = v0[k1]
if (f1 === undefined) {
wU8(0)
} else if (f1 === null) {
return false
wU8(2)
} else {
wU8(1)
if (f1 === null || typeof f1 !== 'object' || Array.isArray(f1)) return false
{
const at2 = at
wU8(0)
let n2 = 0, r2 = 0
for (const k2 in f1) {
switch (k2) {
case "id": {
wU8(0)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
case "name": {
wU8(1)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
default: return false
}
if (++n2 > 255) return false
}
if (r2 !== 2) return false
iv.setUint8(at2, n2)
}
}
break
}
case "launchedBy": {
wU8(24)
const f1 = v0[k1]
if (f1 === undefined) {
wU8(0)
} else if (f1 === null) {
return false
wU8(2)
} else {
wU8(1)
if (f1 === null || typeof f1 !== 'object' || Array.isArray(f1)) return false
{
const at2 = at
wU8(0)
let n2 = 0, r2 = 0
for (const k2 in f1) {
switch (k2) {
case "agentId": {
wU8(0)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
case "name": {
wU8(1)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
default: return false
}
if (++n2 > 255) return false
}
if (r2 !== 2) return false
iv.setUint8(at2, n2)
}
}
break
}
case "viaKywai": {
wU8(25)
const f1 = v0[k1]
if (f1 === undefined) {
wU8(0)
} else if (f1 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f1 !== 'boolean') return false
wU8(f1 ? 1 : 0)
}
break
}
case "routineProposal": {
wU8(26)
const f1 = v0[k1]
if (f1 === undefined) {
wU8(0)
} else if (f1 === null) {
return false
wU8(2)
} else {
wU8(1)
if (f1 === null || typeof f1 !== 'object' || Array.isArray(f1)) return false
{
const at2 = at
wU8(0)
let n2 = 0, r2 = 0
for (const k2 in f1) {
switch (k2) {
case "status": {
wU8(0)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
case "name": {
wU8(1)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
case "request": {
wU8(2)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
case "trigger": {
wU8(3)
const f2 = f1[k2]
if (!wDyn(f2)) return false
break
}
case "command": {
wU8(4)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
case "routineId": {
wU8(5)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'string') return false
wStr(f2)
}
break
}
case "decidedAt": {
wU8(6)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'number') return false
wF64(f2)
}
break
}
default: return false
}
if (++n2 > 255) return false
}
if (r2 !== 4) return false
iv.setUint8(at2, n2)
}
}
break
}
case "templateProposal": {
wU8(27)
const f1 = v0[k1]
if (f1 === undefined) {
wU8(0)
} else if (f1 === null) {
return false
wU8(2)
} else {
wU8(1)
if (f1 === null || typeof f1 !== 'object' || Array.isArray(f1)) return false
{
const at2 = at
wU8(0)
let n2 = 0, r2 = 0
for (const k2 in f1) {
switch (k2) {
case "status": {
wU8(0)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
case "name": {
wU8(1)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
case "prompt": {
wU8(2)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
case "count": {
wU8(3)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'number') return false
wF64(f2)
break
}
case "agentId": {
wU8(4)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'string') return false
wStr(f2)
}
break
}
case "agentName": {
wU8(5)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'string') return false
wStr(f2)
}
break
}
case "templateId": {
wU8(6)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'string') return false
wStr(f2)
}
break
}
case "command": {
wU8(7)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'string') return false
wStr(f2)
}
break
}
case "decidedAt": {
wU8(8)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'number') return false
wF64(f2)
}
break
}
default: return false
}
if (++n2 > 255) return false
}
if (r2 !== 4) return false
iv.setUint8(at2, n2)
}
}
break
}
case "skillProposal": {
wU8(28)
const f1 = v0[k1]
if (f1 === undefined) {
wU8(0)
} else if (f1 === null) {
return false
wU8(2)
} else {
wU8(1)
if (f1 === null || typeof f1 !== 'object' || Array.isArray(f1)) return false
{
const at2 = at
wU8(0)
let n2 = 0, r2 = 0
for (const k2 in f1) {
switch (k2) {
case "status": {
wU8(0)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
case "query": {
wU8(1)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
case "items": {
wU8(2)
r2++
const f2 = f1[k2]
if (!Array.isArray(f2)) return false
wU8(1)
wU32(f2.length)
for (let i3 = 0; i3 < f2.length; i3++) {
const v3 = f2[i3]
if (!wDyn(v3)) return false
}
break
}
case "decidedAt": {
wU8(3)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'number') return false
wF64(f2)
}
break
}
default: return false
}
if (++n2 > 255) return false
}
if (r2 !== 3) return false
iv.setUint8(at2, n2)
}
}
break
}
case "connectGuide": {
wU8(29)
const f1 = v0[k1]
if (f1 === undefined) {
wU8(0)
} else if (f1 === null) {
return false
wU8(2)
} else {
wU8(1)
if (f1 === null || typeof f1 !== 'object' || Array.isArray(f1)) return false
{
const at2 = at
wU8(0)
let n2 = 0, r2 = 0
for (const k2 in f1) {
switch (k2) {
case "items": {
wU8(0)
r2++
const f2 = f1[k2]
if (!Array.isArray(f2)) return false
wU8(1)
wU32(f2.length)
for (let i3 = 0; i3 < f2.length; i3++) {
const v3 = f2[i3]
if (!wDyn(v3)) return false
}
break
}
case "fix": {
wU8(1)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'string') return false
wStr(f2)
}
break
}
case "fixUrl": {
wU8(2)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'string') return false
wStr(f2)
}
break
}
default: return false
}
if (++n2 > 255) return false
}
if (r2 !== 1) return false
iv.setUint8(at2, n2)
}
}
break
}
case "instagramPost": {
wU8(30)
const f1 = v0[k1]
if (f1 === undefined) {
wU8(0)
} else if (f1 === null) {
return false
wU8(2)
} else {
wU8(1)
if (f1 === null || typeof f1 !== 'object' || Array.isArray(f1)) return false
{
const at2 = at
wU8(0)
let n2 = 0, r2 = 0
for (const k2 in f1) {
switch (k2) {
case "status": {
wU8(0)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
case "video": {
wU8(1)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
case "caption": {
wU8(2)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
case "username": {
wU8(3)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'string') return false
wStr(f2)
}
break
}
case "permalink": {
wU8(4)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'string') return false
wStr(f2)
}
break
}
case "error": {
wU8(5)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'string') return false
wStr(f2)
}
break
}
case "auto": {
wU8(6)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'boolean') return false
wU8(f2 ? 1 : 0)
}
break
}
case "trial": {
wU8(7)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'boolean') return false
wU8(f2 ? 1 : 0)
}
break
}
case "cover": {
wU8(8)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'string') return false
wStr(f2)
}
break
}
case "covers": {
wU8(9)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (!Array.isArray(f2)) return false
wU8(1)
wU32(f2.length)
for (let i3 = 0; i3 < f2.length; i3++) {
const v3 = f2[i3]
if (!wDyn(v3)) return false
}
}
break
}
case "coverAtMs": {
wU8(10)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'number') return false
wF64(f2)
}
break
}
case "decidedAt": {
wU8(11)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'number') return false
wF64(f2)
}
break
}
case "scheduledFor": {
wU8(12)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'number') return false
wF64(f2)
}
break
}
case "batch": {
wU8(13)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (f2 === null || typeof f2 !== 'object' || Array.isArray(f2)) return false
{
const at3 = at
wU8(0)
let n3 = 0, r3 = 0
for (const k3 in f2) {
switch (k3) {
case "messageId": {
wU8(0)
const f3 = f2[k3]
if (!wDyn(f3)) return false
break
}
case "n": {
wU8(1)
const f3 = f2[k3]
if (!wDyn(f3)) return false
break
}
case "total": {
wU8(2)
const f3 = f2[k3]
if (!wDyn(f3)) return false
break
}
default: return false
}
if (++n3 > 255) return false
}
if (r3 !== 0) return false
iv.setUint8(at3, n3)
}
}
break
}
case "secondLife": {
wU8(14)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'boolean') return false
wU8(f2 ? 1 : 0)
}
break
}
case "traits": {
wU8(15)
const f2 = f1[k2]
if (!wDyn(f2)) return false
break
}
default: return false
}
if (++n2 > 255) return false
}
if (r2 !== 3) return false
iv.setUint8(at2, n2)
}
}
break
}
case "reelBatch": {
wU8(31)
const f1 = v0[k1]
if (f1 === undefined) {
wU8(0)
} else if (f1 === null) {
return false
wU8(2)
} else {
wU8(1)
if (f1 === null || typeof f1 !== 'object' || Array.isArray(f1)) return false
{
const at2 = at
wU8(0)
let n2 = 0, r2 = 0
for (const k2 in f1) {
switch (k2) {
case "status": {
wU8(0)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
case "total": {
wU8(1)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'number') return false
wF64(f2)
break
}
case "perDay": {
wU8(2)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'number') return false
wF64(f2)
break
}
case "items": {
wU8(3)
r2++
const f2 = f1[k2]
if (!Array.isArray(f2)) return false
wU8(1)
wU32(f2.length)
for (let i3 = 0; i3 < f2.length; i3++) {
const v3 = f2[i3]
if (!wDyn(v3)) return false
}
break
}
case "failed": {
wU8(4)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'number') return false
wF64(f2)
}
break
}
case "decidedAt": {
wU8(5)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'number') return false
wF64(f2)
}
break
}
default: return false
}
if (++n2 > 255) return false
}
if (r2 !== 4) return false
iv.setUint8(at2, n2)
}
}
break
}
case "reelMap": {
wU8(32)
const f1 = v0[k1]
if (f1 === undefined) {
wU8(0)
} else if (f1 === null) {
return false
wU8(2)
} else {
wU8(1)
if (f1 === null || typeof f1 !== 'object' || Array.isArray(f1)) return false
{
const at2 = at
wU8(0)
let n2 = 0, r2 = 0
for (const k2 in f1) {
switch (k2) {
case "median": {
wU8(0)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'number') return false
wF64(f2)
break
}
case "points": {
wU8(1)
r2++
const f2 = f1[k2]
if (!Array.isArray(f2)) return false
wU8(1)
wU32(f2.length)
for (let i3 = 0; i3 < f2.length; i3++) {
const v3 = f2[i3]
if (!wDyn(v3)) return false
}
break
}
case "lessons": {
wU8(2)
r2++
const f2 = f1[k2]
if (!Array.isArray(f2)) return false
wU8(1)
wU32(f2.length)
for (let i3 = 0; i3 < f2.length; i3++) {
const v3 = f2[i3]
if (typeof v3 !== 'string') return false
wStr(v3)
}
break
}
default: return false
}
if (++n2 > 255) return false
}
if (r2 !== 3) return false
iv.setUint8(at2, n2)
}
}
break
}
case "instagramReplies": {
wU8(33)
const f1 = v0[k1]
if (f1 === undefined) {
wU8(0)
} else if (f1 === null) {
return false
wU8(2)
} else {
wU8(1)
if (f1 === null || typeof f1 !== 'object' || Array.isArray(f1)) return false
{
const at2 = at
wU8(0)
let n2 = 0, r2 = 0
for (const k2 in f1) {
switch (k2) {
case "status": {
wU8(0)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
case "username": {
wU8(1)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'string') return false
wStr(f2)
}
break
}
case "items": {
wU8(2)
r2++
const f2 = f1[k2]
if (!Array.isArray(f2)) return false
wU8(1)
wU32(f2.length)
for (let i3 = 0; i3 < f2.length; i3++) {
const v3 = f2[i3]
if (!wDyn(v3)) return false
}
break
}
default: return false
}
if (++n2 > 255) return false
}
if (r2 !== 2) return false
iv.setUint8(at2, n2)
}
}
break
}
case "tiktokPost": {
wU8(34)
const f1 = v0[k1]
if (f1 === undefined) {
wU8(0)
} else if (f1 === null) {
return false
wU8(2)
} else {
wU8(1)
if (f1 === null || typeof f1 !== 'object' || Array.isArray(f1)) return false
{
const at2 = at
wU8(0)
let n2 = 0, r2 = 0
for (const k2 in f1) {
switch (k2) {
case "status": {
wU8(0)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
case "scheduledFor": {
wU8(1)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'number') return false
wF64(f2)
}
break
}
case "video": {
wU8(2)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
case "caption": {
wU8(3)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
case "name": {
wU8(4)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'string') return false
wStr(f2)
}
break
}
case "direct": {
wU8(5)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'boolean') return false
wU8(f2 ? 1 : 0)
break
}
case "privacyOptions": {
wU8(6)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (!Array.isArray(f2)) return false
wU8(1)
wU32(f2.length)
for (let i3 = 0; i3 < f2.length; i3++) {
const v3 = f2[i3]
if (typeof v3 !== 'string') return false
wStr(v3)
}
}
break
}
case "commentDisabled": {
wU8(7)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'boolean') return false
wU8(f2 ? 1 : 0)
}
break
}
case "duetDisabled": {
wU8(8)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'boolean') return false
wU8(f2 ? 1 : 0)
}
break
}
case "stitchDisabled": {
wU8(9)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'boolean') return false
wU8(f2 ? 1 : 0)
}
break
}
case "maxSeconds": {
wU8(10)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'number') return false
wF64(f2)
}
break
}
case "mode": {
wU8(11)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'string') return false
wStr(f2)
}
break
}
case "privacy": {
wU8(12)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'string') return false
wStr(f2)
}
break
}
case "postId": {
wU8(13)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'string') return false
wStr(f2)
}
break
}
case "error": {
wU8(14)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'string') return false
wStr(f2)
}
break
}
case "auto": {
wU8(15)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'boolean') return false
wU8(f2 ? 1 : 0)
}
break
}
case "coverAtMs": {
wU8(16)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'number') return false
wF64(f2)
}
break
}
case "decidedAt": {
wU8(17)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'number') return false
wF64(f2)
}
break
}
default: return false
}
if (++n2 > 255) return false
}
if (r2 !== 4) return false
iv.setUint8(at2, n2)
}
}
break
}
case "publicarPost": {
wU8(35)
const f1 = v0[k1]
if (f1 === undefined) {
wU8(0)
} else if (f1 === null) {
return false
wU8(2)
} else {
wU8(1)
if (f1 === null || typeof f1 !== 'object' || Array.isArray(f1)) return false
{
const at2 = at
wU8(0)
let n2 = 0, r2 = 0
for (const k2 in f1) {
switch (k2) {
case "status": {
wU8(0)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
case "video": {
wU8(1)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
case "items": {
wU8(2)
r2++
const f2 = f1[k2]
if (!Array.isArray(f2)) return false
wU8(1)
wU32(f2.length)
for (let i3 = 0; i3 < f2.length; i3++) {
const v3 = f2[i3]
if (!wDyn(v3)) return false
}
break
}
case "decidedAt": {
wU8(3)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'number') return false
wF64(f2)
}
break
}
default: return false
}
if (++n2 > 255) return false
}
if (r2 !== 3) return false
iv.setUint8(at2, n2)
}
}
break
}
case "scriptReview": {
wU8(36)
const f1 = v0[k1]
if (f1 === undefined) {
wU8(0)
} else if (f1 === null) {
return false
wU8(2)
} else {
wU8(1)
if (f1 === null || typeof f1 !== 'object' || Array.isArray(f1)) return false
{
const at2 = at
wU8(0)
let n2 = 0, r2 = 0
for (const k2 in f1) {
switch (k2) {
case "status": {
wU8(0)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
case "title": {
wU8(1)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
case "scenes": {
wU8(2)
r2++
const f2 = f1[k2]
if (!Array.isArray(f2)) return false
wU8(1)
wU32(f2.length)
for (let i3 = 0; i3 < f2.length; i3++) {
const v3 = f2[i3]
if (v3 === null || typeof v3 !== 'object' || Array.isArray(v3)) return false
{
const at4 = at
wU8(0)
let n4 = 0, r4 = 0
for (const k4 in v3) {
switch (k4) {
case "heading": {
wU8(0)
const f4 = v3[k4]
if (!wDyn(f4)) return false
break
}
case "narration": {
wU8(1)
const f4 = v3[k4]
if (!wDyn(f4)) return false
break
}
default: return false
}
if (++n4 > 255) return false
}
if (r4 !== 0) return false
iv.setUint8(at4, n4)
}
}
break
}
case "decidedAt": {
wU8(3)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'number') return false
wF64(f2)
}
break
}
default: return false
}
if (++n2 > 255) return false
}
if (r2 !== 3) return false
iv.setUint8(at2, n2)
}
}
break
}
case "graphicsReview": {
wU8(37)
const f1 = v0[k1]
if (f1 === undefined) {
wU8(0)
} else if (f1 === null) {
return false
wU8(2)
} else {
wU8(1)
if (f1 === null || typeof f1 !== 'object' || Array.isArray(f1)) return false
{
const at2 = at
wU8(0)
let n2 = 0, r2 = 0
for (const k2 in f1) {
switch (k2) {
case "status": {
wU8(0)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
case "title": {
wU8(1)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
case "seconds": {
wU8(2)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'number') return false
wF64(f2)
break
}
case "items": {
wU8(3)
r2++
const f2 = f1[k2]
if (!Array.isArray(f2)) return false
wU8(1)
wU32(f2.length)
for (let i3 = 0; i3 < f2.length; i3++) {
const v3 = f2[i3]
if (v3 === null || typeof v3 !== 'object' || Array.isArray(v3)) return false
{
const at4 = at
wU8(0)
let n4 = 0, r4 = 0
for (const k4 in v3) {
switch (k4) {
case "id": {
wU8(0)
const f4 = v3[k4]
if (!wDyn(f4)) return false
break
}
case "text": {
wU8(1)
const f4 = v3[k4]
if (!wDyn(f4)) return false
break
}
case "kind": {
wU8(2)
const f4 = v3[k4]
if (!wDyn(f4)) return false
break
}
case "start": {
wU8(3)
const f4 = v3[k4]
if (!wDyn(f4)) return false
break
}
case "duration": {
wU8(4)
const f4 = v3[k4]
if (!wDyn(f4)) return false
break
}
case "on": {
wU8(5)
const f4 = v3[k4]
if (!wDyn(f4)) return false
break
}
default: return false
}
if (++n4 > 255) return false
}
if (r4 !== 0) return false
iv.setUint8(at4, n4)
}
}
break
}
case "blurs": {
wU8(4)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'number') return false
wF64(f2)
break
}
case "preview": {
wU8(5)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'string') return false
wStr(f2)
}
break
}
case "credits": {
wU8(6)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'number') return false
wF64(f2)
break
}
case "decidedAt": {
wU8(7)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'number') return false
wF64(f2)
}
break
}
default: return false
}
if (++n2 > 255) return false
}
if (r2 !== 6) return false
iv.setUint8(at2, n2)
}
}
break
}
case "cineReview": {
wU8(38)
const f1 = v0[k1]
if (f1 === undefined) {
wU8(0)
} else if (f1 === null) {
return false
wU8(2)
} else {
wU8(1)
if (f1 === null || typeof f1 !== 'object' || Array.isArray(f1)) return false
{
const at2 = at
wU8(0)
let n2 = 0, r2 = 0
for (const k2 in f1) {
switch (k2) {
case "status": {
wU8(0)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
case "title": {
wU8(1)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
case "format": {
wU8(2)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
case "look": {
wU8(3)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
case "idea": {
wU8(4)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'string') return false
wStr(f2)
}
break
}
case "shots": {
wU8(5)
r2++
const f2 = f1[k2]
if (!Array.isArray(f2)) return false
wU8(1)
wU32(f2.length)
for (let i3 = 0; i3 < f2.length; i3++) {
const v3 = f2[i3]
if (v3 === null || typeof v3 !== 'object' || Array.isArray(v3)) return false
{
const at4 = at
wU8(0)
let n4 = 0, r4 = 0
for (const k4 in v3) {
switch (k4) {
case "n": {
wU8(0)
const f4 = v3[k4]
if (!wDyn(f4)) return false
break
}
case "seconds": {
wU8(1)
const f4 = v3[k4]
if (!wDyn(f4)) return false
break
}
case "what": {
wU8(2)
const f4 = v3[k4]
if (!wDyn(f4)) return false
break
}
case "speech": {
wU8(3)
const f4 = v3[k4]
if (!wDyn(f4)) return false
break
}
case "image": {
wU8(4)
const f4 = v3[k4]
if (!wDyn(f4)) return false
break
}
case "rev": {
wU8(5)
const f4 = v3[k4]
if (!wDyn(f4)) return false
break
}
default: return false
}
if (++n4 > 255) return false
}
if (r4 !== 0) return false
iv.setUint8(at4, n4)
}
}
break
}
case "level": {
wU8(6)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'string') return false
wStr(f2)
}
break
}
case "credits": {
wU8(7)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (f2 === null || typeof f2 !== 'object' || Array.isArray(f2)) return false
{
const at3 = at
wU8(0)
let n3 = 0, r3 = 0
for (const k3 in f2) {
switch (k3) {
case "images": {
wU8(0)
r3++
const f3 = f2[k3]
if (typeof f3 !== 'number') return false
wF64(f3)
break
}
case "clips": {
wU8(1)
r3++
const f3 = f2[k3]
if (typeof f3 !== 'number') return false
wF64(f3)
break
}
case "likely": {
wU8(2)
r3++
const f3 = f2[k3]
if (typeof f3 !== 'number') return false
wF64(f3)
break
}
case "shotImage": {
wU8(3)
r3++
const f3 = f2[k3]
if (typeof f3 !== 'number') return false
wF64(f3)
break
}
case "left": {
wU8(4)
const f3 = f2[k3]
if (f3 === undefined) {
wU8(0)
} else if (f3 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f3 !== 'number') return false
wF64(f3)
}
break
}
default: return false
}
if (++n3 > 255) return false
}
if (r3 !== 4) return false
iv.setUint8(at3, n3)
}
}
break
}
case "usd": {
wU8(8)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (f2 === null || typeof f2 !== 'object' || Array.isArray(f2)) return false
{
const at3 = at
wU8(0)
let n3 = 0, r3 = 0
for (const k3 in f2) {
switch (k3) {
case "clips": {
wU8(0)
r3++
const f3 = f2[k3]
if (typeof f3 !== 'number') return false
wF64(f3)
break
}
case "likely": {
wU8(1)
r3++
const f3 = f2[k3]
if (typeof f3 !== 'number') return false
wF64(f3)
break
}
case "shotImage": {
wU8(2)
r3++
const f3 = f2[k3]
if (typeof f3 !== 'number') return false
wF64(f3)
break
}
default: return false
}
if (++n3 > 255) return false
}
if (r3 !== 3) return false
iv.setUint8(at3, n3)
}
}
break
}
case "redrawing": {
wU8(9)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'number') return false
wF64(f2)
}
break
}
case "note": {
wU8(10)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'string') return false
wStr(f2)
}
break
}
case "video": {
wU8(11)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'string') return false
wStr(f2)
}
break
}
case "fallbacks": {
wU8(12)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (!Array.isArray(f2)) return false
wU8(1)
wU32(f2.length)
for (let i3 = 0; i3 < f2.length; i3++) {
const v3 = f2[i3]
if (typeof v3 !== 'number') return false
wF64(v3)
}
}
break
}
case "decidedAt": {
wU8(13)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'number') return false
wF64(f2)
}
break
}
default: return false
}
if (++n2 > 255) return false
}
if (r2 !== 5) return false
iv.setUint8(at2, n2)
}
}
break
}
case "direct": {
wU8(39)
const f1 = v0[k1]
if (f1 === undefined) {
wU8(0)
} else if (f1 === null) {
return false
wU8(2)
} else {
wU8(1)
if (f1 === null || typeof f1 !== 'object' || Array.isArray(f1)) return false
{
const at2 = at
wU8(0)
let n2 = 0, r2 = 0
for (const k2 in f1) {
switch (k2) {
case "agentId": {
wU8(0)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
case "name": {
wU8(1)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
default: return false
}
if (++n2 > 255) return false
}
if (r2 !== 2) return false
iv.setUint8(at2, n2)
}
}
break
}
case "hilos": {
wU8(40)
const f1 = v0[k1]
if (f1 === undefined) {
wU8(0)
} else if (f1 === null) {
return false
wU8(2)
} else {
wU8(1)
if (!Array.isArray(f1)) return false
wU8(1)
wU32(f1.length)
for (let i2 = 0; i2 < f1.length; i2++) {
const v2 = f1[i2]
if (v2 === null || typeof v2 !== 'object' || Array.isArray(v2)) return false
{
const at3 = at
wU8(0)
let n3 = 0, r3 = 0
for (const k3 in v2) {
switch (k3) {
case "conversationId": {
wU8(0)
r3++
const f3 = v2[k3]
if (typeof f3 !== 'string') return false
wStr(f3)
break
}
case "sent": {
wU8(1)
const f3 = v2[k3]
if (f3 === undefined) {
wU8(0)
} else if (f3 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f3 !== 'boolean') return false
wU8(f3 ? 1 : 0)
}
break
}
case "done": {
wU8(2)
const f3 = v2[k3]
if (f3 === undefined) {
wU8(0)
} else if (f3 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f3 !== 'string') return false
wStr(f3)
}
break
}
default: return false
}
if (++n3 > 255) return false
}
if (r3 !== 1) return false
iv.setUint8(at3, n3)
}
}
}
break
}
case "versions": {
wU8(41)
const f1 = v0[k1]
if (f1 === undefined) {
wU8(0)
} else if (f1 === null) {
return false
wU8(2)
} else {
wU8(1)
if (f1 === null || typeof f1 !== 'object' || Array.isArray(f1)) return false
{
const at2 = at
wU8(0)
let n2 = 0, r2 = 0
for (const k2 in f1) {
switch (k2) {
case "current": {
wU8(0)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'number') return false
wF64(f2)
break
}
case "others": {
wU8(1)
r2++
const f2 = f1[k2]
if (!Array.isArray(f2)) return false
wU8(1)
wU32(f2.length)
for (let i3 = 0; i3 < f2.length; i3++) {
const v3 = f2[i3]
if (!wDyn(v3)) return false
}
break
}
default: return false
}
if (++n2 > 255) return false
}
if (r2 !== 2) return false
iv.setUint8(at2, n2)
}
}
break
}
case "replyTo": {
wU8(42)
const f1 = v0[k1]
if (f1 === undefined) {
wU8(0)
} else if (f1 === null) {
return false
wU8(2)
} else {
wU8(1)
if (f1 === null || typeof f1 !== 'object' || Array.isArray(f1)) return false
{
const at2 = at
wU8(0)
let n2 = 0, r2 = 0
for (const k2 in f1) {
switch (k2) {
case "messageId": {
wU8(0)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
case "agentId": {
wU8(1)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
case "name": {
wU8(2)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
case "excerpt": {
wU8(3)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
default: return false
}
if (++n2 > 255) return false
}
if (r2 !== 4) return false
iv.setUint8(at2, n2)
}
}
break
}
case "madeWith": {
wU8(43)
const f1 = v0[k1]
if (f1 === undefined) {
wU8(0)
} else if (f1 === null) {
return false
wU8(2)
} else {
wU8(1)
if (f1 === null || typeof f1 !== 'object' || Array.isArray(f1)) return false
{
const at2 = at
wU8(0)
let n2 = 0, r2 = 0
for (const k2 in f1) {
switch (k2) {
case "engine": {
wU8(0)
const f2 = f1[k2]
if (!wDyn(f2)) return false
break
}
case "credits": {
wU8(1)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'number') return false
wF64(f2)
break
}
case "prompt": {
wU8(2)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
case "cloud": {
wU8(3)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'boolean') return false
wU8(f2 ? 1 : 0)
break
}
case "ask": {
wU8(4)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (!Array.isArray(f2)) return false
wU8(1)
wU32(f2.length)
for (let i3 = 0; i3 < f2.length; i3++) {
const v3 = f2[i3]
if (!wDyn(v3)) return false
}
}
break
}
default: return false
}
if (++n2 > 255) return false
}
if (r2 !== 3) return false
iv.setUint8(at2, n2)
}
}
break
}
case "template": {
wU8(44)
const f1 = v0[k1]
if (f1 === undefined) {
wU8(0)
} else if (f1 === null) {
return false
wU8(2)
} else {
wU8(1)
if (f1 === null || typeof f1 !== 'object' || Array.isArray(f1)) return false
{
const at2 = at
wU8(0)
let n2 = 0, r2 = 0
for (const k2 in f1) {
switch (k2) {
case "id": {
wU8(0)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
case "name": {
wU8(1)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
default: return false
}
if (++n2 > 255) return false
}
if (r2 !== 2) return false
iv.setUint8(at2, n2)
}
}
break
}
case "importedFrom": {
wU8(45)
const f1 = v0[k1]
if (f1 === undefined) {
wU8(0)
} else if (f1 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f1 !== 'string') return false
wStr(f1)
}
break
}
case "voiceNote": {
wU8(46)
const f1 = v0[k1]
if (f1 === undefined) {
wU8(0)
} else if (f1 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f1 !== 'string') return false
wStr(f1)
}
break
}
case "questions": {
wU8(47)
const f1 = v0[k1]
if (f1 === undefined) {
wU8(0)
} else if (f1 === null) {
return false
wU8(2)
} else {
wU8(1)
if (f1 === null || typeof f1 !== 'object' || Array.isArray(f1)) return false
{
const at2 = at
wU8(0)
let n2 = 0, r2 = 0
for (const k2 in f1) {
switch (k2) {
case "items": {
wU8(0)
r2++
const f2 = f1[k2]
if (!Array.isArray(f2)) return false
wU8(1)
wU32(f2.length)
for (let i3 = 0; i3 < f2.length; i3++) {
const v3 = f2[i3]
if (!wDyn(v3)) return false
}
break
}
case "answered": {
wU8(1)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (f2 === null || typeof f2 !== 'object' || Array.isArray(f2)) return false
{
const at3 = at
wU8(0)
let n3 = 0, r3 = 0
for (const k3 in f2) {
switch (k3) {
case "at": {
wU8(0)
r3++
const f3 = f2[k3]
if (typeof f3 !== 'number') return false
wF64(f3)
break
}
case "answers": {
wU8(1)
r3++
const f3 = f2[k3]
if (!Array.isArray(f3)) return false
wU8(1)
wU32(f3.length)
for (let i4 = 0; i4 < f3.length; i4++) {
const v4 = f3[i4]
if (!wDyn(v4)) return false
}
break
}
default: return false
}
if (++n3 > 255) return false
}
if (r3 !== 2) return false
iv.setUint8(at3, n3)
}
}
break
}
default: return false
}
if (++n2 > 255) return false
}
if (r2 !== 1) return false
iv.setUint8(at2, n2)
}
}
break
}
case "recipe": {
wU8(48)
const f1 = v0[k1]
if (f1 === undefined) {
wU8(0)
} else if (f1 === null) {
return false
wU8(2)
} else {
wU8(1)
if (f1 === null || typeof f1 !== 'object' || Array.isArray(f1)) return false
{
const at2 = at
wU8(0)
let n2 = 0, r2 = 0
for (const k2 in f1) {
switch (k2) {
case "name": {
wU8(0)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'string') return false
wStr(f2)
break
}
case "templateId": {
wU8(1)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'string') return false
wStr(f2)
}
break
}
case "steps": {
wU8(2)
r2++
const f2 = f1[k2]
if (!Array.isArray(f2)) return false
wU8(1)
wU32(f2.length)
for (let i3 = 0; i3 < f2.length; i3++) {
const v3 = f2[i3]
if (typeof v3 !== 'string') return false
wStr(v3)
}
break
}
case "index": {
wU8(3)
r2++
const f2 = f1[k2]
if (typeof f2 !== 'number') return false
wF64(f2)
break
}
case "auto": {
wU8(4)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'boolean') return false
wU8(f2 ? 1 : 0)
}
break
}
default: return false
}
if (++n2 > 255) return false
}
if (r2 !== 3) return false
iv.setUint8(at2, n2)
}
}
break
}
case "liveTranscript": {
wU8(49)
const f1 = v0[k1]
if (f1 === undefined) {
wU8(0)
} else if (f1 === null) {
return false
wU8(2)
} else {
wU8(1)
if (f1 === null || typeof f1 !== 'object' || Array.isArray(f1)) return false
{
const at2 = at
wU8(0)
let n2 = 0, r2 = 0
for (const k2 in f1) {
switch (k2) {
case "lines": {
wU8(0)
r2++
const f2 = f1[k2]
if (!Array.isArray(f2)) return false
wU8(1)
wU32(f2.length)
for (let i3 = 0; i3 < f2.length; i3++) {
const v3 = f2[i3]
if (!wDyn(v3)) return false
}
break
}
case "live": {
wU8(1)
const f2 = f1[k2]
if (f2 === undefined) {
wU8(0)
} else if (f2 === null) {
return false
wU8(2)
} else {
wU8(1)
if (typeof f2 !== 'boolean') return false
wU8(f2 ? 1 : 0)
}
break
}
default: return false
}
if (++n2 > 255) return false
}
if (r2 !== 1) return false
iv.setUint8(at2, n2)
}
}
break
}
default: return false
}
if (++n1 > 255) return false
}
if (r1 !== 4) return false
iv.setUint8(at1, n1)
}
}
if (!wDyn(a1)) return false
return true
}
const decode = () => {
let t
if (rU8() === 0) t = null
else {
const n0 = rU32()
const a0 = new Array(n0)
for (let i0 = 0; i0 < n0; i0++) {
let v0
{
const o1 = {}
const n1 = rU8()
for (let j1 = 0; j1 < n1; j1++) {
switch (rU8()) {
case 0: {
let v1
v1 = rStr()
o1["id"] = v1
break
}
case 1: {
let v1
v1 = rStr()
o1["projectId"] = v1
break
}
case 2: {
let v1
{
const g2 = rU8()
if (g2 === 0) v1 = undefined
else if (g2 === 2) v1 = null
else {
v1 = rStr()
}
}
o1["runId"] = v1
break
}
case 3: {
let v1
{
const g2 = rU8()
if (g2 === 0) v1 = undefined
else if (g2 === 2) v1 = null
else {
v1 = rStr()
}
}
o1["clientMessageId"] = v1
break
}
case 4: {
let v1
v1 = rDyn()
o1["author"] = v1
break
}
case 5: {
let v1
v1 = rStr()
o1["text"] = v1
break
}
case 6: {
let v1
v1 = rF64()
o1["createdAt"] = v1
break
}
case 7: {
let v1
{
const g2 = rU8()
if (g2 === 0) v1 = undefined
else if (g2 === 2) v1 = null
else {
if (rU8() === 0) v1 = null
else {
const n3 = rU32()
const a3 = new Array(n3)
for (let i3 = 0; i3 < n3; i3++) {
let v3
{
const o4 = {}
const n4 = rU8()
for (let j4 = 0; j4 < n4; j4++) {
switch (rU8()) {
case 0: {
let v4
v4 = rStr()
o4["id"] = v4
break
}
case 1: {
let v4
v4 = rStr()
o4["name"] = v4
break
}
case 2: {
let v4
v4 = rStr()
o4["relPath"] = v4
break
}
case 3: {
let v4
v4 = rStr()
o4["mime"] = v4
break
}
case 4: {
let v4
v4 = rF64()
o4["size"] = v4
break
}
case 5: {
let v4
v4 = rDyn()
o4["zip"] = v4
break
}
default: {
const k4 = rStr()
o4[k4] = rDyn()
}
}
}
v3 = o4
}
a3[i3] = v3
}
v1 = a3
}
}
}
o1["attachments"] = v1
break
}
case 8: {
let v1
{
const g2 = rU8()
if (g2 === 0) v1 = undefined
else if (g2 === 2) v1 = null
else {
if (rU8() === 0) v1 = null
else {
const n3 = rU32()
const a3 = new Array(n3)
for (let i3 = 0; i3 < n3; i3++) {
let v3
v3 = rStr()
a3[i3] = v3
}
v1 = a3
}
}
}
o1["taskIds"] = v1
break
}
case 9: {
let v1
{
const g2 = rU8()
if (g2 === 0) v1 = undefined
else if (g2 === 2) v1 = null
else {
{
const o3 = {}
const n3 = rU8()
for (let j3 = 0; j3 < n3; j3++) {
switch (rU8()) {
case 0: {
let v3
v3 = rStr()
o3["inboxId"] = v3
break
}
case 1: {
let v3
v3 = rDyn()
o3["state"] = v3
break
}
case 2: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rU8() === 1
}
}
o3["always"] = v3
break
}
default: {
const k3 = rStr()
o3[k3] = rDyn()
}
}
}
v1 = o3
}
}
}
o1["permission"] = v1
break
}
case 10: {
let v1
{
const g2 = rU8()
if (g2 === 0) v1 = undefined
else if (g2 === 2) v1 = null
else {
if (rU8() === 0) v1 = null
else {
const n3 = rU32()
const a3 = new Array(n3)
for (let i3 = 0; i3 < n3; i3++) {
let v3
v3 = rStr()
a3[i3] = v3
}
v1 = a3
}
}
}
o1["artifactIds"] = v1
break
}
case 11: {
let v1
{
const g2 = rU8()
if (g2 === 0) v1 = undefined
else if (g2 === 2) v1 = null
else {
v1 = rU8() === 1
}
}
o1["streaming"] = v1
break
}
case 12: {
let v1
{
const g2 = rU8()
if (g2 === 0) v1 = undefined
else if (g2 === 2) v1 = null
else {
v1 = rStr()
}
}
o1["tone"] = v1
break
}
case 13: {
let v1
{
const g2 = rU8()
if (g2 === 0) v1 = undefined
else if (g2 === 2) v1 = null
else {
{
const o3 = {}
const n3 = rU8()
for (let j3 = 0; j3 < n3; j3++) {
switch (rU8()) {
case 0: {
let v3
v3 = rStr()
o3["nombre"] = v3
break
}
case 1: {
let v3
v3 = rStr()
o3["clave"] = v3
break
}
case 2: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rStr()
}
}
o3["agente"] = v3
break
}
default: {
const k3 = rStr()
o3[k3] = rDyn()
}
}
}
v1 = o3
}
}
}
o1["sharedFrom"] = v1
break
}
case 14: {
let v1
{
const g2 = rU8()
if (g2 === 0) v1 = undefined
else if (g2 === 2) v1 = null
else {
v1 = rStr()
}
}
o1["sharedAsk"] = v1
break
}
case 15: {
let v1
{
const g2 = rU8()
if (g2 === 0) v1 = undefined
else if (g2 === 2) v1 = null
else {
v1 = rStr()
}
}
o1["lane"] = v1
break
}
case 16: {
let v1
{
const g2 = rU8()
if (g2 === 0) v1 = undefined
else if (g2 === 2) v1 = null
else {
v1 = rStr()
}
}
o1["next"] = v1
break
}
case 17: {
let v1
{
const g2 = rU8()
if (g2 === 0) v1 = undefined
else if (g2 === 2) v1 = null
else {
{
const o3 = {}
const n3 = rU8()
for (let j3 = 0; j3 < n3; j3++) {
switch (rU8()) {
case 0: {
let v3
if (rU8() === 0) v3 = null
else {
const n4 = rU32()
const a4 = new Array(n4)
for (let i4 = 0; i4 < n4; i4++) {
let v4
v4 = rStr()
a4[i4] = v4
}
v3 = a4
}
o3["surfaces"] = v3
break
}
default: {
const k3 = rStr()
o3[k3] = rDyn()
}
}
}
v1 = o3
}
}
}
o1["securityOffer"] = v1
break
}
case 18: {
let v1
{
const g2 = rU8()
if (g2 === 0) v1 = undefined
else if (g2 === 2) v1 = null
else {
{
const o3 = {}
const n3 = rU8()
for (let j3 = 0; j3 < n3; j3++) {
switch (rU8()) {
case 0: {
let v3
v3 = rStr()
o3["attachmentId"] = v3
break
}
default: {
const k3 = rStr()
o3[k3] = rDyn()
}
}
}
v1 = o3
}
}
}
o1["videoNext"] = v1
break
}
case 19: {
let v1
{
const g2 = rU8()
if (g2 === 0) v1 = undefined
else if (g2 === 2) v1 = null
else {
v1 = rStr()
}
}
o1["contract"] = v1
break
}
case 20: {
let v1
{
const g2 = rU8()
if (g2 === 0) v1 = undefined
else if (g2 === 2) v1 = null
else {
{
const o3 = {}
const n3 = rU8()
for (let j3 = 0; j3 < n3; j3++) {
switch (rU8()) {
case 0: {
let v3
v3 = rStr()
o3["status"] = v3
break
}
case 1: {
let v3
if (rU8() === 0) v3 = null
else {
const n4 = rU32()
const a4 = new Array(n4)
for (let i4 = 0; i4 < n4; i4++) {
let v4
v4 = rDyn()
a4[i4] = v4
}
v3 = a4
}
o3["tasks"] = v3
break
}
case 2: {
let v3
v3 = rStr()
o3["request"] = v3
break
}
case 3: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
if (rU8() === 0) v3 = null
else {
const n5 = rU32()
const a5 = new Array(n5)
for (let i5 = 0; i5 < n5; i5++) {
let v5
v5 = rStr()
a5[i5] = v5
}
v3 = a5
}
}
}
o3["attachmentIds"] = v3
break
}
case 4: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rStr()
}
}
o3["contract"] = v3
break
}
case 5: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
if (rU8() === 0) v3 = null
else {
const n5 = rU32()
const a5 = new Array(n5)
for (let i5 = 0; i5 < n5; i5++) {
let v5
v5 = rDyn()
a5[i5] = v5
}
v3 = a5
}
}
}
o3["memory"] = v3
break
}
case 6: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rF64()
}
}
o3["decidedAt"] = v3
break
}
default: {
const k3 = rStr()
o3[k3] = rDyn()
}
}
}
v1 = o3
}
}
}
o1["proposal"] = v1
break
}
case 21: {
let v1
{
const g2 = rU8()
if (g2 === 0) v1 = undefined
else if (g2 === 2) v1 = null
else {
{
const o3 = {}
const n3 = rU8()
for (let j3 = 0; j3 < n3; j3++) {
switch (rU8()) {
case 0: {
let v3
v3 = rStr()
o3["taskId"] = v3
break
}
case 1: {
let v3
v3 = rStr()
o3["title"] = v3
break
}
case 2: {
let v3
v3 = rStr()
o3["status"] = v3
break
}
case 3: {
let v3
if (rU8() === 0) v3 = null
else {
const n4 = rU32()
const a4 = new Array(n4)
for (let i4 = 0; i4 < n4; i4++) {
let v4
v4 = rDyn()
a4[i4] = v4
}
v3 = a4
}
o3["steps"] = v3
break
}
case 4: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rF64()
}
}
o3["hidden"] = v3
break
}
case 5: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
{
const o5 = {}
const n5 = rU8()
for (let j5 = 0; j5 < n5; j5++) {
switch (rU8()) {
case 0: {
let v5
v5 = rDyn()
o5["summary"] = v5
break
}
case 1: {
let v5
v5 = rDyn()
o5["failed"] = v5
break
}
case 2: {
let v5
v5 = rDyn()
o5["add"] = v5
break
}
case 3: {
let v5
v5 = rDyn()
o5["del"] = v5
break
}
default: {
const k5 = rStr()
o5[k5] = rDyn()
}
}
}
v3 = o5
}
}
}
o3["totals"] = v3
break
}
case 6: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rF64()
}
}
o3["seq"] = v3
break
}
case 7: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rStr()
}
}
o3["by"] = v3
break
}
default: {
const k3 = rStr()
o3[k3] = rDyn()
}
}
}
v1 = o3
}
}
}
o1["work"] = v1
break
}
case 22: {
let v1
{
const g2 = rU8()
if (g2 === 0) v1 = undefined
else if (g2 === 2) v1 = null
else {
v1 = rStr()
}
}
o1["rating"] = v1
break
}
case 23: {
let v1
{
const g2 = rU8()
if (g2 === 0) v1 = undefined
else if (g2 === 2) v1 = null
else {
{
const o3 = {}
const n3 = rU8()
for (let j3 = 0; j3 < n3; j3++) {
switch (rU8()) {
case 0: {
let v3
v3 = rStr()
o3["id"] = v3
break
}
case 1: {
let v3
v3 = rStr()
o3["name"] = v3
break
}
default: {
const k3 = rStr()
o3[k3] = rDyn()
}
}
}
v1 = o3
}
}
}
o1["routine"] = v1
break
}
case 24: {
let v1
{
const g2 = rU8()
if (g2 === 0) v1 = undefined
else if (g2 === 2) v1 = null
else {
{
const o3 = {}
const n3 = rU8()
for (let j3 = 0; j3 < n3; j3++) {
switch (rU8()) {
case 0: {
let v3
v3 = rStr()
o3["agentId"] = v3
break
}
case 1: {
let v3
v3 = rStr()
o3["name"] = v3
break
}
default: {
const k3 = rStr()
o3[k3] = rDyn()
}
}
}
v1 = o3
}
}
}
o1["launchedBy"] = v1
break
}
case 25: {
let v1
{
const g2 = rU8()
if (g2 === 0) v1 = undefined
else if (g2 === 2) v1 = null
else {
v1 = rU8() === 1
}
}
o1["viaKywai"] = v1
break
}
case 26: {
let v1
{
const g2 = rU8()
if (g2 === 0) v1 = undefined
else if (g2 === 2) v1 = null
else {
{
const o3 = {}
const n3 = rU8()
for (let j3 = 0; j3 < n3; j3++) {
switch (rU8()) {
case 0: {
let v3
v3 = rStr()
o3["status"] = v3
break
}
case 1: {
let v3
v3 = rStr()
o3["name"] = v3
break
}
case 2: {
let v3
v3 = rStr()
o3["request"] = v3
break
}
case 3: {
let v3
v3 = rDyn()
o3["trigger"] = v3
break
}
case 4: {
let v3
v3 = rStr()
o3["command"] = v3
break
}
case 5: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rStr()
}
}
o3["routineId"] = v3
break
}
case 6: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rF64()
}
}
o3["decidedAt"] = v3
break
}
default: {
const k3 = rStr()
o3[k3] = rDyn()
}
}
}
v1 = o3
}
}
}
o1["routineProposal"] = v1
break
}
case 27: {
let v1
{
const g2 = rU8()
if (g2 === 0) v1 = undefined
else if (g2 === 2) v1 = null
else {
{
const o3 = {}
const n3 = rU8()
for (let j3 = 0; j3 < n3; j3++) {
switch (rU8()) {
case 0: {
let v3
v3 = rStr()
o3["status"] = v3
break
}
case 1: {
let v3
v3 = rStr()
o3["name"] = v3
break
}
case 2: {
let v3
v3 = rStr()
o3["prompt"] = v3
break
}
case 3: {
let v3
v3 = rF64()
o3["count"] = v3
break
}
case 4: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rStr()
}
}
o3["agentId"] = v3
break
}
case 5: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rStr()
}
}
o3["agentName"] = v3
break
}
case 6: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rStr()
}
}
o3["templateId"] = v3
break
}
case 7: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rStr()
}
}
o3["command"] = v3
break
}
case 8: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rF64()
}
}
o3["decidedAt"] = v3
break
}
default: {
const k3 = rStr()
o3[k3] = rDyn()
}
}
}
v1 = o3
}
}
}
o1["templateProposal"] = v1
break
}
case 28: {
let v1
{
const g2 = rU8()
if (g2 === 0) v1 = undefined
else if (g2 === 2) v1 = null
else {
{
const o3 = {}
const n3 = rU8()
for (let j3 = 0; j3 < n3; j3++) {
switch (rU8()) {
case 0: {
let v3
v3 = rStr()
o3["status"] = v3
break
}
case 1: {
let v3
v3 = rStr()
o3["query"] = v3
break
}
case 2: {
let v3
if (rU8() === 0) v3 = null
else {
const n4 = rU32()
const a4 = new Array(n4)
for (let i4 = 0; i4 < n4; i4++) {
let v4
v4 = rDyn()
a4[i4] = v4
}
v3 = a4
}
o3["items"] = v3
break
}
case 3: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rF64()
}
}
o3["decidedAt"] = v3
break
}
default: {
const k3 = rStr()
o3[k3] = rDyn()
}
}
}
v1 = o3
}
}
}
o1["skillProposal"] = v1
break
}
case 29: {
let v1
{
const g2 = rU8()
if (g2 === 0) v1 = undefined
else if (g2 === 2) v1 = null
else {
{
const o3 = {}
const n3 = rU8()
for (let j3 = 0; j3 < n3; j3++) {
switch (rU8()) {
case 0: {
let v3
if (rU8() === 0) v3 = null
else {
const n4 = rU32()
const a4 = new Array(n4)
for (let i4 = 0; i4 < n4; i4++) {
let v4
v4 = rDyn()
a4[i4] = v4
}
v3 = a4
}
o3["items"] = v3
break
}
case 1: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rStr()
}
}
o3["fix"] = v3
break
}
case 2: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rStr()
}
}
o3["fixUrl"] = v3
break
}
default: {
const k3 = rStr()
o3[k3] = rDyn()
}
}
}
v1 = o3
}
}
}
o1["connectGuide"] = v1
break
}
case 30: {
let v1
{
const g2 = rU8()
if (g2 === 0) v1 = undefined
else if (g2 === 2) v1 = null
else {
{
const o3 = {}
const n3 = rU8()
for (let j3 = 0; j3 < n3; j3++) {
switch (rU8()) {
case 0: {
let v3
v3 = rStr()
o3["status"] = v3
break
}
case 1: {
let v3
v3 = rStr()
o3["video"] = v3
break
}
case 2: {
let v3
v3 = rStr()
o3["caption"] = v3
break
}
case 3: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rStr()
}
}
o3["username"] = v3
break
}
case 4: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rStr()
}
}
o3["permalink"] = v3
break
}
case 5: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rStr()
}
}
o3["error"] = v3
break
}
case 6: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rU8() === 1
}
}
o3["auto"] = v3
break
}
case 7: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rU8() === 1
}
}
o3["trial"] = v3
break
}
case 8: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rStr()
}
}
o3["cover"] = v3
break
}
case 9: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
if (rU8() === 0) v3 = null
else {
const n5 = rU32()
const a5 = new Array(n5)
for (let i5 = 0; i5 < n5; i5++) {
let v5
v5 = rDyn()
a5[i5] = v5
}
v3 = a5
}
}
}
o3["covers"] = v3
break
}
case 10: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rF64()
}
}
o3["coverAtMs"] = v3
break
}
case 11: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rF64()
}
}
o3["decidedAt"] = v3
break
}
case 12: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rF64()
}
}
o3["scheduledFor"] = v3
break
}
case 13: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
{
const o5 = {}
const n5 = rU8()
for (let j5 = 0; j5 < n5; j5++) {
switch (rU8()) {
case 0: {
let v5
v5 = rDyn()
o5["messageId"] = v5
break
}
case 1: {
let v5
v5 = rDyn()
o5["n"] = v5
break
}
case 2: {
let v5
v5 = rDyn()
o5["total"] = v5
break
}
default: {
const k5 = rStr()
o5[k5] = rDyn()
}
}
}
v3 = o5
}
}
}
o3["batch"] = v3
break
}
case 14: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rU8() === 1
}
}
o3["secondLife"] = v3
break
}
case 15: {
let v3
v3 = rDyn()
o3["traits"] = v3
break
}
default: {
const k3 = rStr()
o3[k3] = rDyn()
}
}
}
v1 = o3
}
}
}
o1["instagramPost"] = v1
break
}
case 31: {
let v1
{
const g2 = rU8()
if (g2 === 0) v1 = undefined
else if (g2 === 2) v1 = null
else {
{
const o3 = {}
const n3 = rU8()
for (let j3 = 0; j3 < n3; j3++) {
switch (rU8()) {
case 0: {
let v3
v3 = rStr()
o3["status"] = v3
break
}
case 1: {
let v3
v3 = rF64()
o3["total"] = v3
break
}
case 2: {
let v3
v3 = rF64()
o3["perDay"] = v3
break
}
case 3: {
let v3
if (rU8() === 0) v3 = null
else {
const n4 = rU32()
const a4 = new Array(n4)
for (let i4 = 0; i4 < n4; i4++) {
let v4
v4 = rDyn()
a4[i4] = v4
}
v3 = a4
}
o3["items"] = v3
break
}
case 4: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rF64()
}
}
o3["failed"] = v3
break
}
case 5: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rF64()
}
}
o3["decidedAt"] = v3
break
}
default: {
const k3 = rStr()
o3[k3] = rDyn()
}
}
}
v1 = o3
}
}
}
o1["reelBatch"] = v1
break
}
case 32: {
let v1
{
const g2 = rU8()
if (g2 === 0) v1 = undefined
else if (g2 === 2) v1 = null
else {
{
const o3 = {}
const n3 = rU8()
for (let j3 = 0; j3 < n3; j3++) {
switch (rU8()) {
case 0: {
let v3
v3 = rF64()
o3["median"] = v3
break
}
case 1: {
let v3
if (rU8() === 0) v3 = null
else {
const n4 = rU32()
const a4 = new Array(n4)
for (let i4 = 0; i4 < n4; i4++) {
let v4
v4 = rDyn()
a4[i4] = v4
}
v3 = a4
}
o3["points"] = v3
break
}
case 2: {
let v3
if (rU8() === 0) v3 = null
else {
const n4 = rU32()
const a4 = new Array(n4)
for (let i4 = 0; i4 < n4; i4++) {
let v4
v4 = rStr()
a4[i4] = v4
}
v3 = a4
}
o3["lessons"] = v3
break
}
default: {
const k3 = rStr()
o3[k3] = rDyn()
}
}
}
v1 = o3
}
}
}
o1["reelMap"] = v1
break
}
case 33: {
let v1
{
const g2 = rU8()
if (g2 === 0) v1 = undefined
else if (g2 === 2) v1 = null
else {
{
const o3 = {}
const n3 = rU8()
for (let j3 = 0; j3 < n3; j3++) {
switch (rU8()) {
case 0: {
let v3
v3 = rStr()
o3["status"] = v3
break
}
case 1: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rStr()
}
}
o3["username"] = v3
break
}
case 2: {
let v3
if (rU8() === 0) v3 = null
else {
const n4 = rU32()
const a4 = new Array(n4)
for (let i4 = 0; i4 < n4; i4++) {
let v4
v4 = rDyn()
a4[i4] = v4
}
v3 = a4
}
o3["items"] = v3
break
}
default: {
const k3 = rStr()
o3[k3] = rDyn()
}
}
}
v1 = o3
}
}
}
o1["instagramReplies"] = v1
break
}
case 34: {
let v1
{
const g2 = rU8()
if (g2 === 0) v1 = undefined
else if (g2 === 2) v1 = null
else {
{
const o3 = {}
const n3 = rU8()
for (let j3 = 0; j3 < n3; j3++) {
switch (rU8()) {
case 0: {
let v3
v3 = rStr()
o3["status"] = v3
break
}
case 1: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rF64()
}
}
o3["scheduledFor"] = v3
break
}
case 2: {
let v3
v3 = rStr()
o3["video"] = v3
break
}
case 3: {
let v3
v3 = rStr()
o3["caption"] = v3
break
}
case 4: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rStr()
}
}
o3["name"] = v3
break
}
case 5: {
let v3
v3 = rU8() === 1
o3["direct"] = v3
break
}
case 6: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
if (rU8() === 0) v3 = null
else {
const n5 = rU32()
const a5 = new Array(n5)
for (let i5 = 0; i5 < n5; i5++) {
let v5
v5 = rStr()
a5[i5] = v5
}
v3 = a5
}
}
}
o3["privacyOptions"] = v3
break
}
case 7: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rU8() === 1
}
}
o3["commentDisabled"] = v3
break
}
case 8: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rU8() === 1
}
}
o3["duetDisabled"] = v3
break
}
case 9: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rU8() === 1
}
}
o3["stitchDisabled"] = v3
break
}
case 10: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rF64()
}
}
o3["maxSeconds"] = v3
break
}
case 11: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rStr()
}
}
o3["mode"] = v3
break
}
case 12: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rStr()
}
}
o3["privacy"] = v3
break
}
case 13: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rStr()
}
}
o3["postId"] = v3
break
}
case 14: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rStr()
}
}
o3["error"] = v3
break
}
case 15: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rU8() === 1
}
}
o3["auto"] = v3
break
}
case 16: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rF64()
}
}
o3["coverAtMs"] = v3
break
}
case 17: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rF64()
}
}
o3["decidedAt"] = v3
break
}
default: {
const k3 = rStr()
o3[k3] = rDyn()
}
}
}
v1 = o3
}
}
}
o1["tiktokPost"] = v1
break
}
case 35: {
let v1
{
const g2 = rU8()
if (g2 === 0) v1 = undefined
else if (g2 === 2) v1 = null
else {
{
const o3 = {}
const n3 = rU8()
for (let j3 = 0; j3 < n3; j3++) {
switch (rU8()) {
case 0: {
let v3
v3 = rStr()
o3["status"] = v3
break
}
case 1: {
let v3
v3 = rStr()
o3["video"] = v3
break
}
case 2: {
let v3
if (rU8() === 0) v3 = null
else {
const n4 = rU32()
const a4 = new Array(n4)
for (let i4 = 0; i4 < n4; i4++) {
let v4
v4 = rDyn()
a4[i4] = v4
}
v3 = a4
}
o3["items"] = v3
break
}
case 3: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rF64()
}
}
o3["decidedAt"] = v3
break
}
default: {
const k3 = rStr()
o3[k3] = rDyn()
}
}
}
v1 = o3
}
}
}
o1["publicarPost"] = v1
break
}
case 36: {
let v1
{
const g2 = rU8()
if (g2 === 0) v1 = undefined
else if (g2 === 2) v1 = null
else {
{
const o3 = {}
const n3 = rU8()
for (let j3 = 0; j3 < n3; j3++) {
switch (rU8()) {
case 0: {
let v3
v3 = rStr()
o3["status"] = v3
break
}
case 1: {
let v3
v3 = rStr()
o3["title"] = v3
break
}
case 2: {
let v3
if (rU8() === 0) v3 = null
else {
const n4 = rU32()
const a4 = new Array(n4)
for (let i4 = 0; i4 < n4; i4++) {
let v4
{
const o5 = {}
const n5 = rU8()
for (let j5 = 0; j5 < n5; j5++) {
switch (rU8()) {
case 0: {
let v5
v5 = rDyn()
o5["heading"] = v5
break
}
case 1: {
let v5
v5 = rDyn()
o5["narration"] = v5
break
}
default: {
const k5 = rStr()
o5[k5] = rDyn()
}
}
}
v4 = o5
}
a4[i4] = v4
}
v3 = a4
}
o3["scenes"] = v3
break
}
case 3: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rF64()
}
}
o3["decidedAt"] = v3
break
}
default: {
const k3 = rStr()
o3[k3] = rDyn()
}
}
}
v1 = o3
}
}
}
o1["scriptReview"] = v1
break
}
case 37: {
let v1
{
const g2 = rU8()
if (g2 === 0) v1 = undefined
else if (g2 === 2) v1 = null
else {
{
const o3 = {}
const n3 = rU8()
for (let j3 = 0; j3 < n3; j3++) {
switch (rU8()) {
case 0: {
let v3
v3 = rStr()
o3["status"] = v3
break
}
case 1: {
let v3
v3 = rStr()
o3["title"] = v3
break
}
case 2: {
let v3
v3 = rF64()
o3["seconds"] = v3
break
}
case 3: {
let v3
if (rU8() === 0) v3 = null
else {
const n4 = rU32()
const a4 = new Array(n4)
for (let i4 = 0; i4 < n4; i4++) {
let v4
{
const o5 = {}
const n5 = rU8()
for (let j5 = 0; j5 < n5; j5++) {
switch (rU8()) {
case 0: {
let v5
v5 = rDyn()
o5["id"] = v5
break
}
case 1: {
let v5
v5 = rDyn()
o5["text"] = v5
break
}
case 2: {
let v5
v5 = rDyn()
o5["kind"] = v5
break
}
case 3: {
let v5
v5 = rDyn()
o5["start"] = v5
break
}
case 4: {
let v5
v5 = rDyn()
o5["duration"] = v5
break
}
case 5: {
let v5
v5 = rDyn()
o5["on"] = v5
break
}
default: {
const k5 = rStr()
o5[k5] = rDyn()
}
}
}
v4 = o5
}
a4[i4] = v4
}
v3 = a4
}
o3["items"] = v3
break
}
case 4: {
let v3
v3 = rF64()
o3["blurs"] = v3
break
}
case 5: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rStr()
}
}
o3["preview"] = v3
break
}
case 6: {
let v3
v3 = rF64()
o3["credits"] = v3
break
}
case 7: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rF64()
}
}
o3["decidedAt"] = v3
break
}
default: {
const k3 = rStr()
o3[k3] = rDyn()
}
}
}
v1 = o3
}
}
}
o1["graphicsReview"] = v1
break
}
case 38: {
let v1
{
const g2 = rU8()
if (g2 === 0) v1 = undefined
else if (g2 === 2) v1 = null
else {
{
const o3 = {}
const n3 = rU8()
for (let j3 = 0; j3 < n3; j3++) {
switch (rU8()) {
case 0: {
let v3
v3 = rStr()
o3["status"] = v3
break
}
case 1: {
let v3
v3 = rStr()
o3["title"] = v3
break
}
case 2: {
let v3
v3 = rStr()
o3["format"] = v3
break
}
case 3: {
let v3
v3 = rStr()
o3["look"] = v3
break
}
case 4: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rStr()
}
}
o3["idea"] = v3
break
}
case 5: {
let v3
if (rU8() === 0) v3 = null
else {
const n4 = rU32()
const a4 = new Array(n4)
for (let i4 = 0; i4 < n4; i4++) {
let v4
{
const o5 = {}
const n5 = rU8()
for (let j5 = 0; j5 < n5; j5++) {
switch (rU8()) {
case 0: {
let v5
v5 = rDyn()
o5["n"] = v5
break
}
case 1: {
let v5
v5 = rDyn()
o5["seconds"] = v5
break
}
case 2: {
let v5
v5 = rDyn()
o5["what"] = v5
break
}
case 3: {
let v5
v5 = rDyn()
o5["speech"] = v5
break
}
case 4: {
let v5
v5 = rDyn()
o5["image"] = v5
break
}
case 5: {
let v5
v5 = rDyn()
o5["rev"] = v5
break
}
default: {
const k5 = rStr()
o5[k5] = rDyn()
}
}
}
v4 = o5
}
a4[i4] = v4
}
v3 = a4
}
o3["shots"] = v3
break
}
case 6: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rStr()
}
}
o3["level"] = v3
break
}
case 7: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
{
const o5 = {}
const n5 = rU8()
for (let j5 = 0; j5 < n5; j5++) {
switch (rU8()) {
case 0: {
let v5
v5 = rF64()
o5["images"] = v5
break
}
case 1: {
let v5
v5 = rF64()
o5["clips"] = v5
break
}
case 2: {
let v5
v5 = rF64()
o5["likely"] = v5
break
}
case 3: {
let v5
v5 = rF64()
o5["shotImage"] = v5
break
}
case 4: {
let v5
{
const g6 = rU8()
if (g6 === 0) v5 = undefined
else if (g6 === 2) v5 = null
else {
v5 = rF64()
}
}
o5["left"] = v5
break
}
default: {
const k5 = rStr()
o5[k5] = rDyn()
}
}
}
v3 = o5
}
}
}
o3["credits"] = v3
break
}
case 8: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
{
const o5 = {}
const n5 = rU8()
for (let j5 = 0; j5 < n5; j5++) {
switch (rU8()) {
case 0: {
let v5
v5 = rF64()
o5["clips"] = v5
break
}
case 1: {
let v5
v5 = rF64()
o5["likely"] = v5
break
}
case 2: {
let v5
v5 = rF64()
o5["shotImage"] = v5
break
}
default: {
const k5 = rStr()
o5[k5] = rDyn()
}
}
}
v3 = o5
}
}
}
o3["usd"] = v3
break
}
case 9: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rF64()
}
}
o3["redrawing"] = v3
break
}
case 10: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rStr()
}
}
o3["note"] = v3
break
}
case 11: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rStr()
}
}
o3["video"] = v3
break
}
case 12: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
if (rU8() === 0) v3 = null
else {
const n5 = rU32()
const a5 = new Array(n5)
for (let i5 = 0; i5 < n5; i5++) {
let v5
v5 = rF64()
a5[i5] = v5
}
v3 = a5
}
}
}
o3["fallbacks"] = v3
break
}
case 13: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rF64()
}
}
o3["decidedAt"] = v3
break
}
default: {
const k3 = rStr()
o3[k3] = rDyn()
}
}
}
v1 = o3
}
}
}
o1["cineReview"] = v1
break
}
case 39: {
let v1
{
const g2 = rU8()
if (g2 === 0) v1 = undefined
else if (g2 === 2) v1 = null
else {
{
const o3 = {}
const n3 = rU8()
for (let j3 = 0; j3 < n3; j3++) {
switch (rU8()) {
case 0: {
let v3
v3 = rStr()
o3["agentId"] = v3
break
}
case 1: {
let v3
v3 = rStr()
o3["name"] = v3
break
}
default: {
const k3 = rStr()
o3[k3] = rDyn()
}
}
}
v1 = o3
}
}
}
o1["direct"] = v1
break
}
case 40: {
let v1
{
const g2 = rU8()
if (g2 === 0) v1 = undefined
else if (g2 === 2) v1 = null
else {
if (rU8() === 0) v1 = null
else {
const n3 = rU32()
const a3 = new Array(n3)
for (let i3 = 0; i3 < n3; i3++) {
let v3
{
const o4 = {}
const n4 = rU8()
for (let j4 = 0; j4 < n4; j4++) {
switch (rU8()) {
case 0: {
let v4
v4 = rStr()
o4["conversationId"] = v4
break
}
case 1: {
let v4
{
const g5 = rU8()
if (g5 === 0) v4 = undefined
else if (g5 === 2) v4 = null
else {
v4 = rU8() === 1
}
}
o4["sent"] = v4
break
}
case 2: {
let v4
{
const g5 = rU8()
if (g5 === 0) v4 = undefined
else if (g5 === 2) v4 = null
else {
v4 = rStr()
}
}
o4["done"] = v4
break
}
default: {
const k4 = rStr()
o4[k4] = rDyn()
}
}
}
v3 = o4
}
a3[i3] = v3
}
v1 = a3
}
}
}
o1["hilos"] = v1
break
}
case 41: {
let v1
{
const g2 = rU8()
if (g2 === 0) v1 = undefined
else if (g2 === 2) v1 = null
else {
{
const o3 = {}
const n3 = rU8()
for (let j3 = 0; j3 < n3; j3++) {
switch (rU8()) {
case 0: {
let v3
v3 = rF64()
o3["current"] = v3
break
}
case 1: {
let v3
if (rU8() === 0) v3 = null
else {
const n4 = rU32()
const a4 = new Array(n4)
for (let i4 = 0; i4 < n4; i4++) {
let v4
v4 = rDyn()
a4[i4] = v4
}
v3 = a4
}
o3["others"] = v3
break
}
default: {
const k3 = rStr()
o3[k3] = rDyn()
}
}
}
v1 = o3
}
}
}
o1["versions"] = v1
break
}
case 42: {
let v1
{
const g2 = rU8()
if (g2 === 0) v1 = undefined
else if (g2 === 2) v1 = null
else {
{
const o3 = {}
const n3 = rU8()
for (let j3 = 0; j3 < n3; j3++) {
switch (rU8()) {
case 0: {
let v3
v3 = rStr()
o3["messageId"] = v3
break
}
case 1: {
let v3
v3 = rStr()
o3["agentId"] = v3
break
}
case 2: {
let v3
v3 = rStr()
o3["name"] = v3
break
}
case 3: {
let v3
v3 = rStr()
o3["excerpt"] = v3
break
}
default: {
const k3 = rStr()
o3[k3] = rDyn()
}
}
}
v1 = o3
}
}
}
o1["replyTo"] = v1
break
}
case 43: {
let v1
{
const g2 = rU8()
if (g2 === 0) v1 = undefined
else if (g2 === 2) v1 = null
else {
{
const o3 = {}
const n3 = rU8()
for (let j3 = 0; j3 < n3; j3++) {
switch (rU8()) {
case 0: {
let v3
v3 = rDyn()
o3["engine"] = v3
break
}
case 1: {
let v3
v3 = rF64()
o3["credits"] = v3
break
}
case 2: {
let v3
v3 = rStr()
o3["prompt"] = v3
break
}
case 3: {
let v3
v3 = rU8() === 1
o3["cloud"] = v3
break
}
case 4: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
if (rU8() === 0) v3 = null
else {
const n5 = rU32()
const a5 = new Array(n5)
for (let i5 = 0; i5 < n5; i5++) {
let v5
v5 = rDyn()
a5[i5] = v5
}
v3 = a5
}
}
}
o3["ask"] = v3
break
}
default: {
const k3 = rStr()
o3[k3] = rDyn()
}
}
}
v1 = o3
}
}
}
o1["madeWith"] = v1
break
}
case 44: {
let v1
{
const g2 = rU8()
if (g2 === 0) v1 = undefined
else if (g2 === 2) v1 = null
else {
{
const o3 = {}
const n3 = rU8()
for (let j3 = 0; j3 < n3; j3++) {
switch (rU8()) {
case 0: {
let v3
v3 = rStr()
o3["id"] = v3
break
}
case 1: {
let v3
v3 = rStr()
o3["name"] = v3
break
}
default: {
const k3 = rStr()
o3[k3] = rDyn()
}
}
}
v1 = o3
}
}
}
o1["template"] = v1
break
}
case 45: {
let v1
{
const g2 = rU8()
if (g2 === 0) v1 = undefined
else if (g2 === 2) v1 = null
else {
v1 = rStr()
}
}
o1["importedFrom"] = v1
break
}
case 46: {
let v1
{
const g2 = rU8()
if (g2 === 0) v1 = undefined
else if (g2 === 2) v1 = null
else {
v1 = rStr()
}
}
o1["voiceNote"] = v1
break
}
case 47: {
let v1
{
const g2 = rU8()
if (g2 === 0) v1 = undefined
else if (g2 === 2) v1 = null
else {
{
const o3 = {}
const n3 = rU8()
for (let j3 = 0; j3 < n3; j3++) {
switch (rU8()) {
case 0: {
let v3
if (rU8() === 0) v3 = null
else {
const n4 = rU32()
const a4 = new Array(n4)
for (let i4 = 0; i4 < n4; i4++) {
let v4
v4 = rDyn()
a4[i4] = v4
}
v3 = a4
}
o3["items"] = v3
break
}
case 1: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
{
const o5 = {}
const n5 = rU8()
for (let j5 = 0; j5 < n5; j5++) {
switch (rU8()) {
case 0: {
let v5
v5 = rF64()
o5["at"] = v5
break
}
case 1: {
let v5
if (rU8() === 0) v5 = null
else {
const n6 = rU32()
const a6 = new Array(n6)
for (let i6 = 0; i6 < n6; i6++) {
let v6
v6 = rDyn()
a6[i6] = v6
}
v5 = a6
}
o5["answers"] = v5
break
}
default: {
const k5 = rStr()
o5[k5] = rDyn()
}
}
}
v3 = o5
}
}
}
o3["answered"] = v3
break
}
default: {
const k3 = rStr()
o3[k3] = rDyn()
}
}
}
v1 = o3
}
}
}
o1["questions"] = v1
break
}
case 48: {
let v1
{
const g2 = rU8()
if (g2 === 0) v1 = undefined
else if (g2 === 2) v1 = null
else {
{
const o3 = {}
const n3 = rU8()
for (let j3 = 0; j3 < n3; j3++) {
switch (rU8()) {
case 0: {
let v3
v3 = rStr()
o3["name"] = v3
break
}
case 1: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rStr()
}
}
o3["templateId"] = v3
break
}
case 2: {
let v3
if (rU8() === 0) v3 = null
else {
const n4 = rU32()
const a4 = new Array(n4)
for (let i4 = 0; i4 < n4; i4++) {
let v4
v4 = rStr()
a4[i4] = v4
}
v3 = a4
}
o3["steps"] = v3
break
}
case 3: {
let v3
v3 = rF64()
o3["index"] = v3
break
}
case 4: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rU8() === 1
}
}
o3["auto"] = v3
break
}
default: {
const k3 = rStr()
o3[k3] = rDyn()
}
}
}
v1 = o3
}
}
}
o1["recipe"] = v1
break
}
case 49: {
let v1
{
const g2 = rU8()
if (g2 === 0) v1 = undefined
else if (g2 === 2) v1 = null
else {
{
const o3 = {}
const n3 = rU8()
for (let j3 = 0; j3 < n3; j3++) {
switch (rU8()) {
case 0: {
let v3
if (rU8() === 0) v3 = null
else {
const n4 = rU32()
const a4 = new Array(n4)
for (let i4 = 0; i4 < n4; i4++) {
let v4
v4 = rDyn()
a4[i4] = v4
}
v3 = a4
}
o3["lines"] = v3
break
}
case 1: {
let v3
{
const g4 = rU8()
if (g4 === 0) v3 = undefined
else if (g4 === 2) v3 = null
else {
v3 = rU8() === 1
}
}
o3["live"] = v3
break
}
default: {
const k3 = rStr()
o3[k3] = rDyn()
}
}
}
v1 = o3
}
}
}
o1["liveTranscript"] = v1
break
}
default: {
const k1 = rStr()
o1[k1] = rDyn()
}
}
}
v0 = o1
}
a0[i0] = v0
}
t = a0
}
return t
}
module.exports.upsertChatMessage = function upsertChatMessage (a0, a1) {
  try {
    if (arguments.length <= 2 && encode(a0, a1) && wireCall(call)) return decode()
    return json(...arguments)
  } catch (e) {
    throw jsError(e)
  }
}
}
const guards = {

}
const JS_ERRORS = /^(TypeError|RangeError|SyntaxError|ReferenceError|URIError|EvalError): ([\s\S]*)$/
const jsError = e => {
  const message = typeof e?.message === 'string' ? e.message : ''
  const typed = JS_ERRORS.exec(message)
  if (typed) return new globalThis[typed[1]](typed[2])
  if (/Expected$/.test(e?.code)) return Object.assign(new TypeError(message), { code: e.code })
  if (message.startsWith('Rust panic:')) e.code = 'RUST_PANIC'
  return e
}
const illFormed = v => typeof v === 'string' ? !v.isWellFormed() : Array.isArray(v) && v.some(illFormed)
for (const [name, [isAsync, strings]] of Object.entries(guards)) {
  const f = module.exports[name]
  if (typeof f !== 'function') continue
  const check = a => {
    for (const i of strings) {
      if (illFormed(a[i])) throw new TypeError(`argument ${i + 1} of ${name} has a lone surrogate, which a Rust String cannot hold`)
    }
  }
  module.exports[name] = isAsync
    ? { [name]: async function (...a) { check(a); try { return await f(...a) } catch (e) { throw jsError(e) } } }[name]
    : { [name]: function (...a) { check(a); try { return f(...a) } catch (e) { throw jsError(e) } } }[name]
}
