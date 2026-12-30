// Páginas rediseñadas de kywai.app (diciembre 2026): Inicio, Funciones, Precios, Descargas, Actualizaciones y Ayuda.
// Plantillas en rediseno/paginas/<id>.html y textos en rediseno/textos/<idioma>.json.
//   {{t:clave}}  texto (HTML) en el cuerpo de la página
//   __T("clave") texto dentro del JS de la página (se cambia por la cadena al construir)
// Si una clave falta en un idioma se usa la de es.json (nombres propios, código, rutas…).
// Estilos y scripts comunes: assets/rediseno/ (estilo.css, comun.js, three-kywai.js, logo-svg.js).
import { readFileSync } from 'node:fs'
import { terminar } from './frases.mjs'

export const REDISENO = ['inicio', 'funciones', 'precios', 'descargas', 'actualizaciones', 'ayuda']
const leer = ruta => readFileSync(new URL(ruta, import.meta.url), 'utf8')
const PLANTILLAS = Object.fromEntries(REDISENO.map(id => [id, leer(`./rediseno/paginas/${id}.html`)]))
const IDIOMAS = ['en', 'es', 'pt', 'fr', 'zh', 'hi']
export const TEXTOS_REDISENO = Object.fromEntries(IDIOMAS.map(l => [l, JSON.parse(leer(`./rediseno/textos/${l}.json`))]))
// Scripts que cada página necesita antes del suyo propio (comun.js va siempre primero).
const SCRIPTS = { inicio: ['three-kywai.js', 'cuerpos.js', 'marco3d.js'], funciones: ['cuerpos.js', 'marco3d.js'], precios: ['three-kywai.js', 'logo-svg.js'], descargas: ['three-kywai.js', 'logo-svg.js'] }
const LIBRE = new Set(['actualizaciones', 'ayuda']) // scroll normal, como documentación (sin diapositivas)
const DIAS = JSON.parse(leer('./actualizaciones.json')).dias

/** Claves que faltan en un idioma y que sí deberían traducirse (las que no están en NO_TRADUCIR). */
export function faltanRediseno() {
  const es = TEXTOS_REDISENO.es, fallos = []
  for (const l of IDIOMAS) for (const k of Object.keys(TEXTOS_REDISENO[l])) if (!(k in es)) fallos.push(`${l}: clave desconocida ${k}`)
  for (const id of REDISENO) for (const m of PLANTILLAS[id].matchAll(/\{\{t:([\w.]+)\}\}|__T\("([\w.]+)"\)/g)) { const k = m[1] || m[2]; if (!(k in es)) fallos.push(`${id}: falta ${k} en es.json`) }
  return fallos
}

const fechaLarga = (lang, f) => new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(f + 'T00:00:00Z'))
const fechaCorta = (lang, f) => new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(f + 'T00:00:00Z'))
const numero = (lang, n) => new Intl.NumberFormat(lang === 'es' ? 'es-ES' : lang).format(n)
const slug = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

/** Registro de cambios real (actualizaciones.json) en el formato de la página: destacados arriba y cambios menores en tabla. */
function diasDe(lang) {
  let viejo = false
  const tx = o => { if (!o) return ''; if (o[lang]) return o[lang]; viejo = true; return o.es || '' }
  const dias = DIAS.map(d => {
    const c = [], l = []
    d.n.forEach((e, i) => {
      const v = e.v ? 'v' + e.v : ''
      if (e.t === 'd') { const h = terminar(lang, tx(e.ti)); c.push([v, h, e.tx ? terminar(lang, tx(e.tx)) : '', e.so === 'nube' ? 'nube' : e.so === 'equipo' ? 'equipo' : /clave|secret|aisla|caja de arena|permiso/i.test(e.ti.es) ? 'seg' : 'nueva', `${d.f}-${i}` + (slug(e.ti.en || '') ? '-' + slug(e.ti.en).slice(0, 40) : '')]) }
      else l.push([v, terminar(lang, tx(e.ti))])
    })
    return { id: d.f, f: fechaLarga(lang, d.f), s: fechaCorta(lang, d.f), c, l }
  })
  return { dias, viejo, total: DIAS.reduce((s, d) => s + d.n.length, 0), primera: DIAS.at(-1).f }
}
const cacheDias = {}

/**
 * La página entera. `o` lleva lo que build.mjs ya sabe de la página: cabecera SEO, enlaces, idioma…
 * o = { id, lang, hreflang, ogLocale, title, description, canonical, site, hreflangs, jsonld, base, url(id,hash), label(id),
 *       cuenta, registro, langLinks, langLabel, navLang, skip, menu, account, download, dl:{win,…}, version, releases,
 *       pie:{privacidad,terminos,licencia,privacidadT,terminosT,licenciaT,reembolsos,vs:[…],acerca}, esc, json }
 */
export function renderRediseno(o) {
  const { id, lang, esc, json, base, url } = o
  const T = TEXTOS_REDISENO[lang], ES = TEXTOS_REDISENO.es
  const t = k => { const v = T[k] ?? ES[k]; if (v === undefined) throw Error(`Rediseño: falta el texto ${k}`); return v }
  const assets = base + 'assets/rediseno/'
  let cuerpo = PLANTILLAS[id].replace(/^<!--.*?-->\n/, '')
  const extra = {}
  if (id === 'actualizaciones') {
    const r = cacheDias[lang] ??= diasDe(lang)
    extra.diasJson = `<script type="application/json" id="dias">${json(r.dias)}</script>`
    extra.viejo = r.viejo ? `<p class="wrap viejo">${esc(t('actualizaciones.viejo'))}</p>` : ''
    extra.ultima = esc(o.version)
    extra['%CAMBIOS%'] = numero(lang, r.total); extra['%DIAS%'] = numero(lang, DIAS.length); extra['%PRIMERA%'] = esc(fechaLarga(lang, r.primera))
  }
  cuerpo = cuerpo
    .replace(/\{\{t:([\w.]+)\}\}/g, (_, k) => t(k))
    .replace(/__T\("([\w.]+)"\)/g, (_, k) => json(t(k).replace(/^assets\//, assets)))
    .replace(/\{\{dl:([\w-]+)\}\}/g, (_, k) => { if (!o.dl[k]) throw Error('Sin descarga: ' + k); return esc(o.dl[k]) })
    .replace('{{dlJson}}', json(o.dl))
    .replace(/\{\{url:([\w-]+)\}\}/g, (_, k) => url(k))
    .replace(/\{\{(diasJson|viejo|ultima)\}\}/g, (_, k) => extra[k] ?? '')
    .replaceAll('{{lang}}', lang).replaceAll('{{version}}', esc(o.version)).replaceAll('{{releases}}', o.releases)
    .replaceAll('{{registro}}', o.registro).replaceAll('{{assets}}', assets).replaceAll('{{base}}', base)
    .replace(/%(CAMBIOS|DIAS|PRIMERA)%/g, m => extra[m] ?? m)
    .replace(/%VERSIONES%/g, () => numero(lang, Number(o.version.split('.')[1]) || 0))
  // Enlaces de la maqueta (x.html) y Mi cuenta: a las páginas reales del idioma.
  const MAQ = { index: 'inicio', funciones: 'funciones', precios: 'precios', descargas: 'descargas', actualizaciones: 'actualizaciones', ayuda: 'ayuda' }
  cuerpo = cuerpo.replace(/(href=\\?")(index|funciones|precios|descargas|actualizaciones|ayuda)\.html(#[\w-]+)?/g, (_, a, p, h) => a + url(MAQ[p], h || ''))
    .replace(/https:\/\/cuenta\.kywai\.app(?=\\?")/g, o.cuenta)
    .replace('<main>', '<main id="main">')
    .replace('</main>\n', `</main>\n${pie(o, t)}\n<script src="${assets}comun.js"></script>\n${(SCRIPTS[id] || []).map(s => `<script src="${assets}${s}"></script>`).join('\n')}\n`)
  const ui = json({ partes: t('ui.partes'), parte: t('ui.parte') })
  return `<!doctype html>
<html lang="${o.hreflang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(o.title)}</title>
<meta name="description" content="${esc(o.description)}">
<meta name="theme-color" content="#0a0b0d">
<meta name="color-scheme" content="dark">
<meta name="referrer" content="strict-origin-when-cross-origin">
<link rel="canonical" href="${o.canonical}">
${o.hreflangs}
<meta property="og:type" content="website">
<meta property="og:site_name" content="kywai">
<meta property="og:title" content="${esc(o.title)}">
<meta property="og:description" content="${esc(o.description)}">
<meta property="og:url" content="${o.canonical}">
<meta property="og:image" content="${o.site}assets/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(o.title)}">
<meta property="og:locale" content="${o.ogLocale}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(o.title)}">
<meta name="twitter:description" content="${esc(o.description)}">
<meta name="twitter:image" content="${o.site}assets/og.png">
<script type="application/ld+json">${o.jsonld}</script>
<link rel="icon" href="${base}assets/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="${base}assets/apple-touch-icon.png">
<link rel="preload" href="${base}assets/fonts/inter-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${assets}estilo.css">
<link rel="stylesheet" href="${assets}web.css">
</head>
<body class="rediseno page-${id}" data-pagina="${id}"${LIBRE.has(id) ? ' data-libre' : ''}>
<a class="skip" href="#main">${esc(o.skip)}</a>
${cabecera(o)}
${cuerpo.trim()}
<script type="application/json" id="ui-textos">${ui}</script>
<script type="module" src="${base}assets/heycatch.js"></script>
</body>
</html>
`
}

/** Cabecera de las páginas nuevas: logo, cinco páginas, idioma, «Mi kywai» y Descargar. */
export function cabecera(o) {
  const { esc, url, id } = o
  const nav = ['funciones', 'precios', 'descargas', 'actualizaciones', 'ayuda']
  const a = p => `<a href="${url(p)}"${p === id ? ' class="on" aria-current="page"' : ''}>${esc(o.label(p))}</a>`
  return `<header class="top"><div class="wrap">
<a class="brand" href="${url('inicio')}" aria-label="kywai"><img src="${o.base}assets/rediseno/kywai-simbolo.svg" alt="" width="26" height="26">kywai</a>
<nav class="nav" aria-label="kywai">${nav.map(a).join('')}</nav>
<details class="menu-movil"><summary aria-label="${esc(o.menu)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg></summary><nav aria-label="${esc(o.menu)}">${['inicio', ...nav, 'agentes', 'conectores', 'cloud', 'guias'].map(a).join('')}</nav></details>
<details class="idioma lang"><summary aria-label="${esc(o.navLang)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z"/></svg><span>${esc(o.langLabel)}</span></summary><ul>${o.langLinks}</ul></details>
<a class="btn btn-acceder" href="${o.cuenta}" aria-label="${esc(o.account)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg><span>${esc(o.account)}</span></a><a class="btn btn-pri" href="${url('descargas')}">${esc(o.download)}</a>
</div></header>`
}

function pie(o, t) {
  const { esc, url } = o
  const a = p => `<a href="${url(p)}">${esc(o.label(p))}</a>`
  const p = o.pie
  return `<footer><div class="wrap">
<div><a class="brand" href="${url('inicio')}" aria-label="kywai"><img src="${o.base}assets/rediseno/kywai-simbolo.svg" alt="" width="26" height="26">kywai</a><p class="pie-lema">${esc(t('ui.pie'))}</p><a class="pie-nvidia" href="https://www.nvidia.com/en-us/startups/" rel="noopener"><img src="${o.base}assets/marcas/nvidia-inception.svg" alt="NVIDIA Inception Program" width="79" height="34" loading="lazy"></a></div>
<div><h4>${esc(t('ui.producto'))}</h4><nav>${['funciones', 'precios', 'descargas', 'actualizaciones', 'cloud'].map(a).join('')}</nav></div>
<div><h4>${esc(t('ui.mas'))}</h4><nav>${['como', 'agentes', 'conectores', 'dispositivos', p.acerca ? 'acerca' : null].filter(Boolean).map(a).join('')}</nav></div>
<div><h4>${esc(o.label('ayuda'))}</h4><nav>${a('ayuda')}${a('guias')}<a href="${o.cuenta}">${esc(o.account)}</a><a href="https://github.com/Yiku21/kywai">GitHub</a><a href="https://ko-fi.com/yilsander">${esc(t('ui.apoyar'))}</a></nav></div>
<div class="fine"><p>${esc(t('ui.demo'))}</p><nav class="pie-legal"><a href="${p.licencia}">${esc(p.licenciaT)}</a><span class="footer-legal"><a href="${p.privacidad}">${esc(p.privacidadT)}</a><a href="${p.terminos}">${esc(p.terminosT)}</a></span>${['reembolsos', ...p.vs].map(a).join('')}<a href="${o.site}llms.txt">llms.txt</a></nav><p class="pie-marca">© 2026 NVIDIA, the NVIDIA logo, and NVIDIA Inception are trademarks and/or registered trademarks of NVIDIA Corporation in the U.S. and other countries.</p></div>
</div></footer>`
}
