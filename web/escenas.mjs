// Escenas de scroll del resto de la web (la de la portada es relato.mjs): Dispositivos.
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

