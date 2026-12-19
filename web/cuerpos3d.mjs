/* Prepara las imágenes de los cuerpos 3D (grafito y cobre) de las pantallas de la web, para que el navegador no tenga
   que usar WebGL al bajar por la página (iba a tirones). Rehazlas si cambia el tamaño o la pose de alguna pantalla.
   Uso: node web/build.mjs --preview && (cd web/preview && python3 -m http.server 8765) y luego node web/cuerpos3d.mjs
   Escribe web/assets/rediseno/cuerpos/*.webp y web/assets/rediseno/cuerpos.js (el índice). Necesita Playwright. */
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)('playwright')
import fs from 'node:fs'
import path from 'node:path'
const AQUI = path.dirname(new URL(import.meta.url).pathname), DIR = path.join(AQUI, 'assets/rediseno/cuerpos'), BASE = process.env.BASE || 'http://localhost:8765/'
const PAGINAS = ['', 'features/'], DISEÑOS = { a: { width: 1440, height: 900 }, m: { width: 390, height: 844 } }, NITIDEZ = 1
fs.rmSync(DIR, { recursive: true, force: true }); fs.mkdirSync(DIR, { recursive: true })
const three = fs.readFileSync(path.join(AQUI, 'assets/rediseno/three-kywai.js'), 'utf8'), indice = {}
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
for (const [dis, viewport] of Object.entries(DISEÑOS)) for (const pag of PAGINAS) {
  const ctx = await b.newContext({ viewport, reducedMotion: 'reduce', deviceScaleFactor: 1 }), p = await ctx.newPage()
  // al preparar, la página carga three.js aunque normalmente no lo necesite
  await p.route(/\/cuerpos\.js(\?|$)/, r => r.fulfill({ contentType: 'text/javascript', body: (pag ? three : '') + '\nwindow.KYWAI_CUERPOS = {};' }))
  await p.goto(`${BASE}${pag}?captura3d=${NITIDEZ}`, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500)
  const fotos = await p.evaluate(async () => {
    const quita = o => Object.fromEntries(Object.entries(o).filter(([, v]) => typeof v === 'number'))
    return window.kywai.marco3dCaptura.map(c => {
      const v = c.vivo(), f = c.op.fotogramas
      if (f) return { id: c.id, fotos: Array.from({ length: f.n }, (_, i) => v.foto(f.en(i / (f.n - 1)))) }
      const ps = c.op.pose ? c.op.pose(0, 0) : {}
      return { id: c.id, reposo: quita(ps), fotos: [v.foto(ps)] }
    })
  })
  for (const { id, reposo, fotos: fs2 } of fotos) {
    const f = fs2.map((x, i) => { const n = `${id}-${dis}${fs2.length > 1 ? '-' + i : ''}.webp`; fs.writeFileSync(path.join(DIR, n), Buffer.from(x.url.split(',')[1], 'base64')); return n })
    ;(indice[id] ||= {})[dis] = { M: fs2[0].M, W: fs2[0].W, H: fs2[0].H, f, ...(reposo ? { reposo } : {}) }
    console.log(dis, id, f.length, 'imagen(es)', fs2[0].W + 'x' + fs2[0].H)
  }
  await ctx.close()
}
await b.close()
fs.writeFileSync(path.join(AQUI, 'assets/rediseno/cuerpos.js'), `/* Hecho por web/cuerpos3d.mjs: cuerpos 3D prehechos (no editar a mano). */\nwindow.KYWAI_CUERPOS = ${JSON.stringify(indice)};\n`)
