// «Manos libres»: lo que el Agente kywai escribe y señala ENCIMA de tu pantalla (16 dic 2026: «que te conteste
// escribiendo encima de la pantalla y que pueda hacer anotaciones donde quiere que mires», como Skydive y Freefall).
//
// Una capa transparente del tamaño de la pantalla principal, siempre encima, que no coge el foco ni los clics (los
// atraviesan) y que no sale en las capturas del agente (setContentProtection). Pinta:
//  - la respuesta, en una tarjeta abajo en el centro, que se va sola al rato;
//  - señales (círculo, recuadro, flecha o número de paso, con su texto) donde quiere que mires, que también se van.
import { mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { LOGO_SVG } from './logoKywai'
import { app } from './sistema'
import { macLayer, type LayerCommand } from './pantallaEncimaMac'

export type MarkShape = 'circulo' | 'recuadro' | 'flecha' | 'paso'

/** Una señal, en puntos de la pantalla (los del ratón). */
export interface ScreenMark {
  forma: MarkShape
  x: number
  y: number
  ancho?: number
  alto?: number
  texto?: string
  numero?: number
}

/** Lo que dura una señal en pantalla. */
export const MARK_MS = 9000
/** Lo que dura la respuesta: un mínimo y un poco más por cada letra, con un tope. */
export function sayMs(text: string): number {
  return Math.min(25_000, 6000 + text.length * 55)
}

/** Deja la señal dentro de la pantalla y con números razonables. */
export function cleanMark(m: ScreenMark, area: { width: number; height: number }): ScreenMark {
  const n = (v: unknown, lo: number, hi: number, def: number): number => {
    const x = Number(v)
    return Number.isFinite(x) ? Math.round(Math.min(hi, Math.max(lo, x))) : def
  }
  const forma: MarkShape = ['circulo', 'recuadro', 'flecha', 'paso'].includes(m.forma) ? m.forma : 'circulo'
  const texto = typeof m.texto === 'string' ? m.texto.replace(/\s+/g, ' ').trim().slice(0, 120) : ''
  return {
    forma,
    x: n(m.x, 0, area.width, area.width / 2),
    y: n(m.y, 0, area.height, area.height / 2),
    ...(forma === 'recuadro' ? { ancho: n(m.ancho, 8, area.width, 160), alto: n(m.alto, 8, area.height, 48) } : {}),
    ...(texto ? { texto } : {}),
    ...(forma === 'paso' ? { numero: n(m.numero, 1, 99, 1) } : {})
  }
}

/** Las órdenes para la capa de la ventana de Tauri (src-tauri/src/capa.rs lee este archivo de la carpeta de datos). */
export const TAURI_LAYER_FILE = 'capa-ordenes.json'
let tauriSeq = 0
let tauriQueue: Array<LayerCommand & { seq: number }> = []

function tauriLayer(cmd: LayerCommand): void {
  tauriSeq++
  // El número empieza en la hora: si el núcleo se reinicia, la capa no confunde órdenes nuevas con viejas.
  if (tauriSeq === 1) tauriSeq = Date.now()
  tauriQueue = [...tauriQueue.slice(-19), { ...cmd, seq: tauriSeq }]
  const file = join(app.getPath('userData'), TAURI_LAYER_FILE)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(`${file}.tmp`, JSON.stringify(tauriQueue))
  renameSync(`${file}.tmp`, file)
}

function send(kind: LayerCommand['kind'], data: unknown, ms: number): void {
  // En el Mac, la capa de Cocoa; en Windows y Linux, la capa de la ventana de Tauri.
  try {
    if (process.platform === 'darwin') macLayer({ kind, data, ms })
    else if (process.env.KYWAI_TAURI === '1') tauriLayer({ kind, data, ms })
  } catch (e) {
    console.warn('[capa] no se pudo pintar', e)
  }
}

/** Señala un sitio de la pantalla (x, y en puntos de la pantalla principal). */
export async function screenMark(m: ScreenMark): Promise<void> {
  // Aquí no se sabe el tamaño de la pantalla: la capa ya recorta lo que se sale.
  send('mark', { ...cleanMark(m, { width: 100_000, height: 100_000 }), ...(PHYSICAL ? { fisico: true } : {}) }, MARK_MS)
}

/**
 * En Windows, las coordenadas de kywai son píxeles de verdad (pantallaSO.ts) y la capa de Tauri mide en
 * puntos: con la escala de Windows (125 %, 150 %…) las señales salían corridas. La página las divide por su escala.
 */
const PHYSICAL = process.platform === 'win32'

export type CursorAction = 'mover' | 'clic' | 'doble' | 'derecho' | 'escribir' | 'tecla' | 'abrir'

/** Lo que dura el cursor del agente en pantalla sin moverse (se renueva con cada acción). */
export const CURSOR_MS = 20_000

/**
 * «Manos libres»: el cursor del Agente kywai, dibujado encima de la pantalla, vuela hasta donde va a actuar y enseña
 * qué hace (un clic con su onda, «Escribiendo…», el atajo). Así se ve siempre dónde está y qué hace, aunque el ratón
 * de verdad vaya muy rápido o no se mueva (teclas). x, y en las mismas unidades que el clic (puntos; píxeles
 * en Windows); sin x, y se queda donde estaba.
 */
export function screenCursor(c: { x?: number; y?: number; accion: CursorAction; texto?: string }): void {
  const data: Record<string, unknown> = { accion: c.accion, texto: (c.texto ?? '').replace(/\s+/g, ' ').trim().slice(0, 80) }
  if (Number.isFinite(c.x) && Number.isFinite(c.y)) Object.assign(data, { x: Math.round(c.x as number), y: Math.round(c.y as number), ...(PHYSICAL ? { fisico: true } : {}) })
  send('cursor', data, CURSOR_MS)
}

export type StatePhase = 'escucha' | 'piensa' | 'hace' | 'hecho' | 'error'

/** «Manos libres»: la píldora de arriba que dice en qué está (pensando, haciendo clic…). Sin texto, se quita. */
export function screenState(texto: string, fase: StatePhase = 'hace', ms = 30_000): void {
  send('estado', { texto: texto.replace(/\s+/g, ' ').trim().slice(0, 120), fase }, texto ? ms : 0)
}

/** Escribe la respuesta encima de la pantalla. */
export async function screenSay(text: string): Promise<void> {
  const clean = text.replace(/\s+\n/g, '\n').trim().slice(0, 600)
  if (clean) send('say', clean, sayMs(clean))
}

/** Lo que dura el logo de «te escucho» sin que se vuelva a pedir (la página lo repite mientras escucha). */
export const LISTEN_MS = 45_000

/** El logo de kywai encima de la pantalla mientras «Manos libres» escucha (on) o se quita (off). */
export function screenListening(on: boolean): void {
  send('escucha', { on }, on ? LISTEN_MS : 0)
}

/** La página de la capa (sin acceso a nada: solo pinta lo que le manda kywai). */
export function layerPage(): string {
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<style>
html,body{margin:0;width:100%;height:100%;background:transparent;overflow:hidden;font:15px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-user-select:none;user-select:none}
.m{position:absolute;pointer-events:none;animation:in .35s ease-out both}
.m.out{animation:out .5s ease-in forwards}
@keyframes in{from{opacity:0;transform:scale(.85)}to{opacity:1;transform:none}}
@keyframes out{to{opacity:0}}
.ring{border:4px solid #f5a524;border-radius:50%;box-shadow:0 0 0 4px rgba(245,165,36,.25),0 0 22px rgba(245,165,36,.55)}
.box{border:3px solid #f5a524;border-radius:10px;box-shadow:0 0 0 4px rgba(245,165,36,.2)}
.step{width:34px;height:34px;border-radius:50%;background:#f5a524;color:#1a1204;font-weight:800;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 12px rgba(0,0,0,.4)}
.arrow{width:0;height:0}
.arrow svg{position:absolute;left:-70px;top:-70px;overflow:visible}
.lbl{position:absolute;white-space:nowrap;background:#14181c;color:#fff;border:1px solid #f5a524;border-radius:8px;padding:4px 10px;font-weight:600;box-shadow:0 4px 14px rgba(0,0,0,.4)}
.say{position:absolute;left:50%;bottom:9%;transform:translateX(-50%);max-width:min(680px,80vw);background:rgba(20,24,28,.94);color:#f2f5f4;border:1px solid rgba(245,165,36,.6);border-radius:16px;padding:14px 20px;font-size:17px;white-space:pre-wrap;box-shadow:0 12px 40px rgba(0,0,0,.45);animation:up .35s ease-out both}
.say.out{animation:out .6s ease-in forwards}
.say b{color:#f5a524}
@keyframes up{from{opacity:0;transform:translate(-50%,12px)}to{opacity:1;transform:translateX(-50%)}}
.ear{position:absolute;left:50%;top:18px;width:66px;height:66px;margin-left:-33px;border-radius:50%;background:rgba(20,24,28,.88);display:flex;align-items:center;justify-content:center;box-shadow:0 0 0 3px rgba(32,126,254,.35),0 8px 26px rgba(0,0,0,.45);animation:pulse 1.8s ease-in-out infinite}
.ear svg{width:48px;height:48px;animation:spin 7s linear infinite}
@keyframes pulse{0%,100%{box-shadow:0 0 0 3px rgba(32,126,254,.35),0 8px 26px rgba(0,0,0,.45)}50%{box-shadow:0 0 0 9px rgba(8,186,125,.18),0 8px 26px rgba(0,0,0,.45)}}
@keyframes spin{to{transform:rotate(360deg)}}
.cur{position:absolute;left:0;top:0;width:30px;height:30px;pointer-events:none;transition:left .45s cubic-bezier(.3,.7,.3,1),top .45s cubic-bezier(.3,.7,.3,1),opacity .4s;filter:drop-shadow(0 3px 6px rgba(0,0,0,.5));z-index:5}
.cur svg{width:30px;height:30px}
.cur .tag{position:absolute;left:30px;top:24px;white-space:nowrap;max-width:360px;overflow:hidden;text-overflow:ellipsis;background:#207EFE;color:#fff;border-radius:8px;padding:3px 9px;font-size:13px;font-weight:600}
.cur .tag:empty{display:none}
.ripple{position:absolute;width:16px;height:16px;margin:-8px 0 0 -8px;border-radius:50%;border:3px solid #f5a524;pointer-events:none;animation:rip .6s ease-out forwards;z-index:4}
@keyframes rip{to{transform:scale(3.4);opacity:0}}
.state{position:absolute;left:50%;top:94px;transform:translateX(-50%);max-width:min(620px,80vw);display:flex;align-items:center;gap:9px;background:rgba(20,24,28,.94);color:#f2f5f4;border:1px solid rgba(32,126,254,.55);border-radius:999px;padding:7px 16px;font-size:14px;font-weight:600;box-shadow:0 8px 26px rgba(0,0,0,.4);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.state i{width:9px;height:9px;border-radius:50%;background:#207EFE;flex:none;animation:blink 1s ease-in-out infinite}
.state.hecho i{background:#08BA7D;animation:none}.state.error i{background:#e5484d;animation:none}
@keyframes blink{50%{opacity:.25}}
@media (prefers-reduced-motion:reduce){.m,.say,.ear,.ear svg,.ripple,.state i{animation:none}.cur{transition:none}}
</style></head><body>
<script>
var LOGO=${JSON.stringify(LOGO_SVG)};
var say=null;
function gone(el,ms){setTimeout(function(){el.classList.add('out');setTimeout(function(){el.remove()},600)},ms)}
var CUR='<svg viewBox="0 0 30 30"><path d="M4 3 L4 25 L10 19.5 L14 28 L18 26.2 L14 18 L22 18 Z" fill="#f5a524" stroke="#14181c" stroke-width="2" stroke-linejoin="round"/></svg>';
function px(d,v){return d&&d.fisico?v/(window.devicePixelRatio||1):v}
function label(el,text,dx,dy){if(!text)return;var l=document.createElement('div');l.className='lbl';l.textContent=text;l.style.left=dx+'px';l.style.top=dy+'px';el.appendChild(l)}
window.kywai=function(o){
 if(o.kind==='escucha'){var e=document.getElementById('ear');clearTimeout(window.earT);if(o.data&&o.data.on){if(!e){e=document.createElement('div');e.id='ear';e.className='ear';e.innerHTML=LOGO;document.body.appendChild(e)}window.earT=setTimeout(function(){var x=document.getElementById('ear');if(x)x.remove()},o.ms)}else if(e)e.remove();return}
 if(o.kind==='clear'){document.body.querySelectorAll('.m,.say,.cur,.state').forEach(function(e){e.remove()});say=null;return}
 if(o.kind==='estado'){var st=document.getElementById('state');clearTimeout(window.stT);var d0=o.data||{};if(!d0.texto){if(st)st.remove();return}if(!st){st=document.createElement('div');st.id='state';document.body.appendChild(st)}st.className='state '+(d0.fase||'');st.innerHTML='<i></i>';st.appendChild(document.createTextNode(d0.texto));window.stT=setTimeout(function(){var x=document.getElementById('state');if(x)x.remove()},o.ms);return}
 if(o.kind==='cursor'){var d=o.data||{},c=document.getElementById('cur');clearTimeout(window.curT);if(!c){c=document.createElement('div');c.id='cur';c.className='cur';c.innerHTML=CUR+'<div class="tag"></div>';c.style.left=(window.innerWidth/2)+'px';c.style.top=(window.innerHeight/2)+'px';document.body.appendChild(c);c.getBoundingClientRect()}
  var x=px(d,d.x),y=px(d,d.y);if(isFinite(x)&&isFinite(y)){c.style.left=(x-4)+'px';c.style.top=(y-3)+'px'}c.querySelector('.tag').textContent=d.texto||'';
  if(/clic|doble|derecho/.test(d.accion||'')&&isFinite(x)){setTimeout(function(){var r=document.createElement('div');r.className='ripple';r.style.left=x+'px';r.style.top=y+'px';document.body.appendChild(r);setTimeout(function(){r.remove()},700)},430)}
  window.curT=setTimeout(function(){var k=document.getElementById('cur');if(k)k.remove()},o.ms);return}
 if(o.kind==='say'){if(say)say.remove();say=document.createElement('div');say.className='say';var b=document.createElement('b');b.textContent='kywai  ';say.appendChild(b);say.appendChild(document.createTextNode(o.data));document.body.appendChild(say);gone(say,o.ms);return}
 var m=o.data,el=document.createElement('div');el.className='m';if(m.fisico){m.x=px(m,m.x);m.y=px(m,m.y);if(m.ancho)m.ancho=px(m,m.ancho);if(m.alto)m.alto=px(m,m.alto)}
 if(m.forma==='recuadro'){el.classList.add('box');el.style.left=(m.x-m.ancho/2)+'px';el.style.top=(m.y-m.alto/2)+'px';el.style.width=m.ancho+'px';el.style.height=m.alto+'px';label(el,m.texto,0,m.alto+8)}
 else if(m.forma==='paso'){el.classList.add('step');el.style.left=(m.x-17)+'px';el.style.top=(m.y-17)+'px';el.textContent=String(m.numero);label(el,m.texto,42,4)}
 else if(m.forma==='flecha'){el.classList.add('arrow');el.style.left=m.x+'px';el.style.top=m.y+'px';el.innerHTML='<svg width="140" height="140" viewBox="0 0 140 140"><path d="M8 8 L58 58" stroke="#f5a524" stroke-width="6" stroke-linecap="round"/><path d="M66 66 L38 58 L58 38 Z" fill="#f5a524"/></svg>';label(el,m.texto,-150,-96)}
 else{el.classList.add('ring');var r=34;el.style.left=(m.x-r)+'px';el.style.top=(m.y-r)+'px';el.style.width=2*r+'px';el.style.height=2*r+'px';label(el,m.texto,2*r+8,r-16)}
 document.body.appendChild(el);gone(el,o.ms)
}
</script></body></html>`
}
