// La capa encima de la pantalla (pantallaEncima.ts) en el Mac: una ventana de
// Cocoa transparente hecha con JavaScript para Automatización (osascript, viene con el Mac). Igual que la de Tauri:
// siempre encima, deja pasar los clics, en todos los escritorios y fuera de las capturas (sharingType = ninguno).
//
// Se habla con ella por un archivo: kywai escribe las órdenes (con un número que crece) y la capa lo mira cada poco.
// Sin nada que enseñar durante un rato, se cierra sola; la siguiente orden la vuelve a abrir.
import { spawn, type ChildProcess } from 'node:child_process'
import { mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { LOGO_PNG_BASE64 } from './logoKywai'

/** El cursor naranja del agente (el mismo dibujo que en Windows, 60×60 para pantallas Retina). */
const CURSOR_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAADwAAAA8CAYAAAA6/NlyAAAACXBIWXMAAAsTAAALEwEAmpwYAAAD3UlEQVRoge2aW4hNURjHP5fkQTJnfeestc+39jlzzt5uY4bkkpKUCNHIZYpyKaLwIEqUkgfkSTwMymVKpjzIA4oHeeFFyuVBRAgz1FAemPDA0joG+3LmODNz5uzLzL++l7P3Ou1f37f+61trb4BBDWpQsRTy9FIU1F6IlFwDcRdyakMhVVf8ZEIeAoAhEFfhP9i/wYS8lkjYo2GgAKOG5vJ+TTptwkABxt/QH9Aw58BAAcYCNH1LCFoPcRF6ANctyBYDj4+ZoQfuywVbHVxfq5JGTM0MPVCdrXYhLu7OK2kWhX40RogsxA24s9VWtw/n1cRxMTMzLAGs48VJS82bYcbHzPA/wDo+tFjdmZku8eMAMBTiBNzZasfHzLBM4NiYGfYQOPJmhr0AjrSZYS+BI2tm2AfgSJoZ9hE4cmaGFQKOjJlhBYEjYWZYYeDQmxn2A3CozQz7CTi0Zob9DBw6M8MqAIfKzLBKwKExM6wicCjMDKsMHLiZYUDAgZkZVhj4yr6cmjTeb049DcbpK0uZjaEHrh/Xd9i/wakt9MBTJsQM+NKenGoYbxbKVpev9/rhDbUVAqZ2/bI+UOAT23Iq5VhOxuZN1XHOct3z/qytcjnfw++EsAjLBNZrZ7FMHNviz/KBtd7mgtqz2exIiALw5wu22rWyeHekQ5f3p/PuMW2nLZXNuucy43I7hB3403lbbVyc+e98a9nhz/K+NZ6K4PIN1NWNCC1wxzlLLZ9bBJbLj0zIq87fZjZkCpXgBH59yvZ3UgZtDiVw+2lLLZzlh2WC3qVSsiFBJJHTd+c17d7eLO9ucmeZCXoBAMNDBfzyhKVmTy2ylnL5pMYwMn/GMUEtzutzp2UKGwMn8KuTliLp/p/Az7XQAza5aONAdw3DQOc4ZhgTUMgfzvtu7M/7srxzhcfwuHwKAMNCA4z+uNXdlg05XXbeu2xOxgf8rNlSafJVy+rqk3apJCyny6XWTybkDO8YvQPyQm9r9GaZHgd2condwzaX81Ao5E3nOH2i4QV+fNxSgtxTJSFoRXUIywM+AmUqkTIXOMfqk4yHR93tpo7NS9xZZlw+COQzKHR/XPqjNx0RcrrnhNna6M/yo6N5Vx/+u4r6YXPQk8+Hk4KaoBdKClrlBNEm9bzZnWU9t70HA4zLOxBRDdXLjRNmT1Ntofu6tDenFhVpYrqAOyGqQi43OWEyGVNNry99GMAEnYHIqq5uBHL5tox1XZ9MPmSC1gbagFRCKMxdJUB/Mk7XE6n0fIiLksnkKMZlh3ue0jcm6GwNl/UQR2GX6zNB7xmng8lkVgT9TIOCGOoXU5e+DvNaMz0AAAAASUVORK5CYII='

export interface LayerCommand {
  kind: 'mark' | 'say' | 'clear' | 'escucha' | 'cursor' | 'estado'
  data: unknown
  ms: number
}

const dir = join(tmpdir(), `kywai-capa-${process.pid}`)
const file = join(dir, 'ordenes.json')
let seq = 0
let queue: Array<LayerCommand & { seq: number }> = []
let child: ChildProcess | null = null

/** Manda una orden a la capa (y la abre si no estaba). */
export function macLayer(cmd: LayerCommand): void {
  seq++
  queue = [...queue.slice(-19), { ...cmd, seq }]
  mkdirSync(dir, { recursive: true })
  const tmp = `${file}.tmp`
  writeFileSync(tmp, JSON.stringify(queue))
  renameSync(tmp, file)
  if (child && child.exitCode === null) return
  const logo = join(dir, 'logo.png')
  writeFileSync(logo, Buffer.from(LOGO_PNG_BASE64, 'base64'))
  const cursor = join(dir, 'cursor.png')
  writeFileSync(cursor, Buffer.from(CURSOR_PNG_BASE64, 'base64'))
  child = spawn('osascript', ['-l', 'JavaScript', '-e', macLayerScript(file, logo, cursor)], { stdio: 'ignore' })
  child.on('error', (e) => console.warn('[capa] no se pudo abrir', e))
  child.on('exit', () => {
    child = null
  })
  child.unref()
}

/** El programa de la capa (JavaScript para Automatización). */
export function macLayerScript(path: string, logo = '', cursor = ''): string {
  return `
ObjC.import('Cocoa');
ObjC.import('stdlib');
var PATH = ${JSON.stringify(path)};
var LOGO = ${JSON.stringify(logo)};
var CURSOR = ${JSON.stringify(cursor)};
var app = $.NSApplication.sharedApplication;
app.setActivationPolicy($.NSApplicationActivationPolicyAccessory);
var fr = $.NSScreen.mainScreen.frame;
var H = fr.size.height;
var win = $.NSWindow.alloc.initWithContentRectStyleMaskBackingDefer(fr, $.NSWindowStyleMaskBorderless, $.NSBackingStoreBuffered, false);
win.setOpaque(false);
win.setBackgroundColor($.NSColor.clearColor);
win.setIgnoresMouseEvents(true);
win.setHasShadow(false);
win.setLevel(1000);
win.setSharingType(0);
win.setCollectionBehavior(1 | 16 | 256);
win.orderFrontRegardless;
var root = win.contentView;
root.setWantsLayer(true);
var AMBER = $.NSColor.colorWithSRGBRedGreenBlueAlpha(0.96, 0.65, 0.14, 1);
var DARK = $.NSColor.colorWithSRGBRedGreenBlueAlpha(0.08, 0.09, 0.11, 0.94);
var items = [];
var say = null;
var last = 0;
var idleSince = Date.now();

function box(x, y, w, h) {
  var v = $.NSView.alloc.initWithFrame($.NSMakeRect(x, H - y - h, w, h));
  v.setWantsLayer(true);
  root.addSubview(v);
  return v;
}
function label(text, x, y, size, maxW) {
  var t = maxW ? $.NSTextField.wrappingLabelWithString($(text)) : $.NSTextField.labelWithString($(text));
  t.setFont($.NSFont.systemFontOfSizeWeight(size, 0.3));
  t.setTextColor($.NSColor.whiteColor);
  if (maxW) t.setPreferredMaxLayoutWidth(maxW);
  t.sizeToFit;
  var s = t.frame.size;
  var pad = 8;
  var bg = box(x, y, s.width + 2 * pad, s.height + 2 * pad - 4);
  bg.layer.setBackgroundColor(DARK.CGColor);
  bg.layer.setCornerRadius(maxW ? 14 : 8);
  bg.layer.setBorderWidth(1);
  bg.layer.setBorderColor(AMBER.CGColor);
  t.setFrameOrigin($.NSMakePoint(pad, pad - 2));
  bg.addSubview(t);
  return bg;
}
function keep(views, ms) { items.push({ views: views, until: Date.now() + ms }); }

function mark(m, ms) {
  var vs = [];
  if (m.forma === 'recuadro') {
    var r = box(m.x - m.ancho / 2, m.y - m.alto / 2, m.ancho, m.alto);
    r.layer.setBorderWidth(3); r.layer.setBorderColor(AMBER.CGColor); r.layer.setCornerRadius(10);
    vs.push(r);
    if (m.texto) vs.push(label(m.texto, m.x - m.ancho / 2, m.y + m.alto / 2 + 8, 14));
  } else if (m.forma === 'paso') {
    var c = box(m.x - 17, m.y - 17, 34, 34);
    c.layer.setBackgroundColor(AMBER.CGColor); c.layer.setCornerRadius(17);
    var n = $.NSTextField.labelWithString($(String(m.numero)));
    n.setFont($.NSFont.boldSystemFontOfSize(17)); n.setTextColor($.NSColor.blackColor); n.setAlignment(2);
    n.setFrame($.NSMakeRect(0, 6, 34, 22)); c.addSubview(n);
    vs.push(c);
    if (m.texto) vs.push(label(m.texto, m.x + 24, m.y - 14, 14));
  } else if (m.forma === 'flecha') {
    var a = $.NSTextField.labelWithString($('\\u2198'));
    a.setFont($.NSFont.boldSystemFontOfSize(64)); a.setTextColor(AMBER);
    a.sizeToFit;
    var sz = a.frame.size;
    var holder = box(m.x - sz.width + 6, m.y - sz.height + 10, sz.width, sz.height);
    holder.addSubview(a);
    vs.push(holder);
    if (m.texto) vs.push(label(m.texto, m.x - sz.width - 120, m.y - sz.height - 30, 14));
  } else {
    var ring = box(m.x - 34, m.y - 34, 68, 68);
    ring.layer.setBorderWidth(4); ring.layer.setBorderColor(AMBER.CGColor); ring.layer.setCornerRadius(34);
    vs.push(ring);
    if (m.texto) vs.push(label(m.texto, m.x + 42, m.y - 14, 14));
  }
  keep(vs, ms);
}

function answer(text, ms) {
  if (say) { say.removeFromSuperview; say = null; }
  var maxW = Math.min(680, fr.size.width * 0.8);
  var v = label('kywai  ' + text, 0, 0, 17, maxW);
  var f = v.frame;
  v.setFrameOrigin($.NSMakePoint((fr.size.width - f.size.width) / 2, H * 0.09));
  say = v;
  keep([v], ms);
}

// «Te escucho»: el logo de kywai arriba en el centro, girando despacio, mientras Manos libres escucha.
var ear = null;
var earUntil = 0;
var angle = 0;
function listen(on, ms) {
  if (on) {
    if (!ear) {
      var bg = box(fr.size.width / 2 - 34, 18, 68, 68);
      bg.layer.setBackgroundColor(DARK.CGColor);
      bg.layer.setCornerRadius(34);
      bg.layer.setBorderWidth(2);
      bg.layer.setBorderColor($.NSColor.colorWithSRGBRedGreenBlueAlpha(0.13, 0.49, 1, 0.6).CGColor);
      var iv = $.NSImageView.alloc.initWithFrame($.NSMakeRect(9, 9, 50, 50));
      if (LOGO) iv.setImage($.NSImage.alloc.initWithContentsOfFile($(LOGO)));
      iv.setImageScaling(3);
      bg.addSubview(iv);
      ear = { bg: bg, iv: iv };
    }
    earUntil = Date.now() + ms;
  } else if (ear) {
    ear.bg.removeFromSuperview;
    ear = null;
  }
}

// «Manos libres»: el cursor del agente. Vuela (en unos 0,45 s) hasta donde va a actuar, con una etiqueta azul que dice
// qué hace y una onda en cada clic. x, y en puntos de la pantalla (arriba a la izquierda), como las señales.
var BLUE = $.NSColor.colorWithSRGBRedGreenBlueAlpha(0.13, 0.49, 1, 1);
var cur = null;
function cursor(d, ms) {
  d = d || {};
  if (!cur) {
    var v = box(fr.size.width / 2, H / 2, 30, 30);
    var iv = $.NSImageView.alloc.initWithFrame($.NSMakeRect(0, 0, 30, 30));
    if (CURSOR) iv.setImage($.NSImage.alloc.initWithContentsOfFile($(CURSOR)));
    iv.setImageScaling(3);
    v.addSubview(iv);
    cur = { v: v, tag: null, x: fr.size.width / 2, y: H / 2, fx: fr.size.width / 2, fy: H / 2, tx: fr.size.width / 2, ty: H / 2, t0: 0, until: 0 };
  }
  if (typeof d.x === 'number' && typeof d.y === 'number') {
    cur.fx = cur.x; cur.fy = cur.y; cur.tx = d.x; cur.ty = d.y; cur.t0 = Date.now();
  }
  if (cur.tag) { cur.tag.removeFromSuperview; cur.tag = null; }
  if (d.texto) {
    var t = $.NSTextField.labelWithString($(String(d.texto)));
    t.setFont($.NSFont.systemFontOfSizeWeight(13, 0.3));
    t.setTextColor($.NSColor.whiteColor);
    t.sizeToFit;
    var s = t.frame.size;
    var w = Math.min(s.width, 360);
    var bg = $.NSView.alloc.initWithFrame($.NSMakeRect(0, 0, w + 18, s.height + 6));
    bg.setWantsLayer(true);
    bg.layer.setBackgroundColor(BLUE.CGColor);
    bg.layer.setCornerRadius(8);
    t.setFrame($.NSMakeRect(9, 3, w, s.height));
    bg.addSubview(t);
    root.addSubview(bg);
    cur.tag = bg;
  }
  cur.accion = d.accion || '';
  cur.rippled = false;
  cur.until = Date.now() + ms;
  placeCursor(Date.now());
}
var ripples = [];
function placeCursor(now) {
  var k = Math.min(1, (now - cur.t0) / 450);
  var e = k < 1 ? 1 - Math.pow(1 - k, 3) : 1;
  cur.x = cur.fx + (cur.tx - cur.fx) * e;
  cur.y = cur.fy + (cur.ty - cur.fy) * e;
  // La punta de la flecha está en (4, 3) del dibujo de 30×30.
  cur.v.setFrameOrigin($.NSMakePoint(cur.x - 4, H - cur.y - 27));
  if (cur.tag) cur.tag.setFrameOrigin($.NSMakePoint(cur.x + 26, H - cur.y - 24 - cur.tag.frame.size.height));
  if (k >= 1 && !cur.rippled && /clic|doble|derecho/.test(cur.accion)) {
    cur.rippled = true;
    var r = box(cur.x - 8, cur.y - 8, 16, 16);
    r.layer.setBorderWidth(3); r.layer.setBorderColor(AMBER.CGColor); r.layer.setCornerRadius(8);
    ripples.push({ v: r, x: cur.x, y: cur.y, t0: now });
  }
}
function stepRipples(now) {
  ripples = ripples.filter(function (rp) {
    var k = (now - rp.t0) / 600;
    if (k >= 1) { rp.v.removeFromSuperview; return false; }
    var size = 16 + 38 * k;
    rp.v.setFrame($.NSMakeRect(rp.x - size / 2, H - rp.y - size / 2, size, size));
    rp.v.layer.setCornerRadius(size / 2);
    rp.v.setAlphaValue(1 - k);
    return true;
  });
}
function dropCursor() {
  if (!cur) return;
  if (cur.tag) cur.tag.removeFromSuperview;
  cur.v.removeFromSuperview;
  cur = null;
}

// «Manos libres»: la píldora de arriba que dice en qué está (pensando, haciendo clic…).
var pill = null;
var pillUntil = 0;
var PHASE = { escucha: [0.13, 0.49, 1], piensa: [0.13, 0.49, 1], hace: [0.96, 0.65, 0.14], hecho: [0.03, 0.73, 0.49], error: [0.94, 0.33, 0.31] };
function state(d, ms) {
  if (pill) { pill.removeFromSuperview; pill = null; }
  d = d || {};
  if (!d.texto || !ms) return;
  var c = PHASE[d.fase] || PHASE.hace;
  var t = $.NSTextField.labelWithString($(String(d.texto)));
  t.setFont($.NSFont.systemFontOfSizeWeight(14, 0.3));
  t.setTextColor($.NSColor.whiteColor);
  t.sizeToFit;
  var s = t.frame.size;
  var w = Math.min(s.width, Math.min(620, fr.size.width * 0.8));
  var h = s.height + 14;
  var bg = box((fr.size.width - (w + 46)) / 2, 94, w + 46, h);
  bg.layer.setBackgroundColor(DARK.CGColor);
  bg.layer.setCornerRadius(h / 2);
  bg.layer.setBorderWidth(1);
  bg.layer.setBorderColor($.NSColor.colorWithSRGBRedGreenBlueAlpha(c[0], c[1], c[2], 0.7).CGColor);
  var dot = $.NSView.alloc.initWithFrame($.NSMakeRect(16, (h - 9) / 2, 9, 9));
  dot.setWantsLayer(true);
  dot.layer.setBackgroundColor($.NSColor.colorWithSRGBRedGreenBlueAlpha(c[0], c[1], c[2], 1).CGColor);
  dot.layer.setCornerRadius(4.5);
  bg.addSubview(dot);
  t.setFrame($.NSMakeRect(33, 7, w, s.height));
  bg.addSubview(t);
  pill = bg;
  pillUntil = Date.now() + ms;
}

function clearAll() {
  items.forEach(function (it) { it.views.forEach(function (v) { v.removeFromSuperview; }); });
  items = [];
  say = null;
  dropCursor();
  state(null, 0);
}

function readOrders() {
  var s = $.NSString.stringWithContentsOfFileEncodingError($(PATH), $.NSUTF8StringEncoding, null);
  if (!s || s.isNil()) return;
  var list;
  try { list = JSON.parse(s.js); } catch (e) { return; }
  list.forEach(function (o) {
    if (o.seq <= last) return;
    last = o.seq;
    idleSince = Date.now();
    if (o.kind === 'clear') clearAll();
    else if (o.kind === 'say') answer(String(o.data), o.ms);
    else if (o.kind === 'mark') mark(o.data, o.ms);
    else if (o.kind === 'escucha') listen(!!(o.data && o.data.on), o.ms);
    else if (o.kind === 'cursor') cursor(o.data, o.ms);
    else if (o.kind === 'estado') state(o.data, o.ms);
  });
}

while (true) {
  readOrders();
  var now = Date.now();
  items = items.filter(function (it) {
    if (it.until > now) return true;
    it.views.forEach(function (v) { v.removeFromSuperview; });
    return false;
  });
  if (ear && now > earUntil) listen(false, 0);
  if (ear) { angle -= 6; ear.iv.setFrameCenterRotation(angle); }
  if (cur && now > cur.until) dropCursor();
  if (cur) placeCursor(now);
  stepRipples(now);
  if (pill && now > pillUntil) state(null, 0);
  var moving = (cur && now - cur.t0 < 500) || ripples.length > 0;
  if (items.length || ear || cur || pill) idleSince = now;
  if (now - idleSince > 60000) $.exit(0);
  // Mientras el cursor vuela o hay una onda, más rápido (que se vea suave); si no, cada 0,15 s.
  $.NSRunLoop.currentRunLoop.runUntilDate($.NSDate.dateWithTimeIntervalSinceNow(moving ? 0.02 : 0.15));
}
`
}
