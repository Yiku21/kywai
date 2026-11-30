// Escenas de scroll del resto de la web (la de la portada es relato.mjs): Dispositivos y Temas.
// Cómo funciona y Actualizaciones reutilizan su marcado y solo reciben data-escena. No llevan textos nuevos:
// salen de los que ya tiene cada página en los 6 idiomas. assets/escenas.js las mueve con el scroll;
// sin JavaScript o con «reducir movimiento» quedan como una lista normal, sin sticky.

const barra = '<div class="escena-barra" aria-hidden="true"><i></i></div>'

// Dispositivos: la cámara va del ordenador al navegador (Cloud) y al móvil (Órbita), con las capturas reales.
export function renderEscenaDispositivos({ s, t, lang, base, esc }) {
  const carpeta = lang === 'es' ? 'es' : 'en'
  const textos = [[s.deviceNames[0], s.deviceBodies[0]], [s.deviceNames[1], s.deviceBodies[1]], [s.deviceNames[3], s.deviceBodies[3]]]
  const pasos = textos.map(([n, b], i) => `<li class="esc-paso${i === 0 ? ' on' : ''}" data-paso="${i}"><span class="esc-num" aria-hidden="true">${i + 1}</span><div><h3>${esc(n)}</h3><p>${esc(b)}</p></div></li>`).join('')
  const pc = `<div class="esc-dev esc-pc"><p class="esc-bar" aria-hidden="true"><i></i><i></i><i></i></p><img src="${base}assets/img/${lang}/escritorio.jpg" alt="${esc(t['hero.shotAlt'])}" width="1600" height="900" loading="lazy" decoding="async"></div>`
  const web = `<div class="esc-dev esc-web"><p class="esc-bar" aria-hidden="true"><i></i><i></i><i></i><span>cuenta.kywai.app</span></p><img src="${base}assets/img/recorrido/${carpeta}/nube.webp" alt="${esc(s.deviceNames[1] + '. ' + s.deviceBodies[1])}" width="1600" height="900" loading="lazy" decoding="async"></div>`
  const movil = `<div class="esc-dev esc-phone"><img src="${base}assets/img/movil-chat.jpg" alt="${esc(t['anywhere.phoneAlt1'])}" width="460" height="727" loading="lazy" decoding="async"></div>`
  return `<section class="escena-sec escena-disp" aria-label="${esc(s.devicesTitle)}"><div class="escena" data-escena="slides" data-pasos="3"><div class="escena-sticky"><div class="wrap esc-grid">`
    + `<ol class="esc-pasos">${pasos}</ol><div class="esc-escena">${[pc, web, movil].map((v, i) => `<div class="esc-slide" data-slide="${i}">${v}</div>`).join('')}</div>`
    + `</div>${barra}</div></div></section>`
}

// Temas: al bajar, el mundo y la app cambian de tema con fundido. Los 3 temas de la app salen de assets/img/<es|en>/ y los 5 mundos de assets/img/mundos/.
const TEMAS_ESCENA = [['submarino', 'mundos', 'webp'], ['mundo-clasico', null], ['relicario', 'mundos', 'webp'], ['marfil', 'app', 'jpg'], ['telar', 'mundos', 'webp'], ['matrix', 'app', 'jpg'], ['navidad', 'mundos', 'webp'], ['orbita', 'app', 'jpg'], ['halloween', 'mundos', 'webp']].filter(x => x[1])
export function renderEscenaTemas({ s, data, lang, base, esc }) {
  const grupos = ['all', 'world', 'city', 'decor', 'office']
  const lista = TEMAS_ESCENA.map(([id, tipo, ext]) => {
    const tema = data.themes.find(x => x.id === id)
    if (!tema) throw Error('Escena de temas: falta el tema ' + id)
    const src = tipo === 'mundos' ? `assets/img/mundos/tema-${id}.${ext}` : `assets/img/${lang === 'es' ? 'es' : 'en'}/tema-${id}.${ext}`
    return { id, tema, src, w: tipo === 'mundos' ? 1280 : 800, h: tipo === 'mundos' ? 720 : 450 }
  })
  const slides = lista.map(({ tema, src, w, h }, i) => `<figure class="esc-slide" data-slide="${i}"><img src="${base}${src}" alt="${esc(tema.text[lang].name)}" width="${w}" height="${h}" loading="lazy" decoding="async"><figcaption><span>${esc(s.themeGroups[grupos.indexOf(tema.group)])}</span><strong>${esc(tema.text[lang].name)}</strong><em>${esc(tema.text[lang].hint)}</em></figcaption></figure>`).join('')
  const puntos = lista.map((_, i) => `<i data-paso="${i}"${i === 0 ? ' class="on"' : ''}></i>`).join('')
  return `<section class="escena-sec escena-temas" aria-label="${esc(s.themesTitle)}"><div class="escena" data-escena="slides" data-pasos="${lista.length}"><div class="escena-sticky"><div class="wrap">`
    + `<div class="esc-escena">${slides}</div><p class="esc-puntos" aria-hidden="true">${puntos}</p></div>${barra}</div></div></section>`
}
