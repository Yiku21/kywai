// Piezas nuevas de la web que salen de la auditoría de heycatch (30 nov 2026): testimonios, tabla de planes,
// preguntas de precios, página de cancelaciones y reembolsos, comparaciones /vs, «Quién está detrás», datos
// estructurados (JSON-LD) y llms.txt. Los textos están en auditoria.mjs; aquí solo el HTML y los datos.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { AUDITORIA, FECHA_COMPARACION } from './auditoria.mjs'
import { terminar } from './frases.mjs'

const AQUI = dirname(fileURLToPath(import.meta.url))
const leer = (nombre, porDefecto) => { try { return JSON.parse(readFileSync(join(AQUI, nombre), 'utf8')) } catch { return porDefecto } }

// Se rellenan a mano con cosas reales (ver los comentarios de cada archivo). Vacíos, no sale nada: no se inventa nada.
export const TESTIMONIOS = leer('testimonios.json', { items: [] })
export const FUNDADOR = leer('fundador.json', {})
export const HAY_FUNDADOR = Boolean(FUNDADOR.nombre && FUNDADOR.historia)

const texto = (v, lang) => (v && typeof v === 'object') ? (v[lang] ?? v.en ?? Object.values(v)[0] ?? '') : (v ?? '')

export const ORGANIZACION = (sitio) => ({
  '@type': 'Organization', '@id': sitio + '#organizacion', name: 'kywai', alternateName: ['kywai.app', 'kywai AI'], url: sitio,
  logo: sitio + 'assets/apple-touch-icon.png',
  // Solo perfiles que el proyecto tiene de verdad. Añadir aquí LinkedIn, X, YouTube, Product Hunt o G2 cuando existan.
  sameAs: ['https://github.com/Yiku21/kywai', 'https://github.com/Yiku21', 'https://ko-fi.com/yilsander'],
})

export function renderTestimonios({ lang, esc, base }) {
  const items = (TESTIMONIOS.items || []).filter(i => i && i.nombre && texto(i.cita, lang))
  if (!items.length) return ''
  const A = AUDITORIA[lang].home
  const tarjeta = i => `<figure class="testimonio"><blockquote><p>“${esc(texto(i.cita, lang))}”</p></blockquote><figcaption>${i.foto ? `<img src="${base}assets/testimonios/${esc(i.foto)}" alt="${esc(i.nombre)}" width="48" height="48" loading="lazy">` : ''}<b>${esc(i.nombre)}</b>${i.rol ? `<span>${esc(texto(i.rol, lang))}</span>` : ''}</figcaption></figure>`
  return `<section class="section testimonios-section" id="testimonios"><div class="wrap"><div class="section-head"><p class="eyebrow">${esc(A.testEyebrow)}</p><h2>${esc(A.testTitle)}</h2></div><div class="testimonios-grid">${items.map(tarjeta).join('')}</div></div></section>`
}

export function renderPreciosExtra({ lang, esc, base }) {
  const P = AUDITORIA[lang].pricing
  const tabla = `<section class="pricing-compare" id="comparar"><div class="wrap"><h2>${esc(P.tableTitle)}</h2><div class="compare-scroll" role="region" aria-label="${esc(P.tableTitle)}" tabindex="0"><table class="compare-table"><thead><tr><td></td>${P.cols.map(c => `<th scope="col">${esc(c)}</th>`).join('')}</tr></thead><tbody>${P.rows.map(([etiqueta, ...celdas]) => `<tr><th scope="row">${esc(etiqueta)}</th>${celdas.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="compare-note">${esc(P.tableNote)}</p></div></section>`
  const preguntas = `<section class="pricing-faq" id="preguntas"><div class="wrap"><h2>${esc(P.faqTitle)}</h2><div class="faq-list">${P.faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div></div></section>`
  return tabla + preguntas + renderTestimonios({ lang, esc, base })
}

export function renderPolitica({ lang, esc, urlTerminos, correo }) {
  const Q = AUDITORIA[lang].policy
  return `<section class="policy-page"><div class="wrap"><div class="policy-grid">${Q.cards.map(([h, p], i) => `<article><span class="eyebrow">0${i + 1}</span><h2>${esc(h)}</h2><p>${esc(p)}</p></article>`).join('')}</div><div class="ctas"><a class="btn btn-primary" href="https://cuenta.kywai.app/cuenta/pagos?lang=${lang}">${esc(Q.contact)} ↗</a><a class="btn btn-ghost" href="mailto:${correo}">${esc(Q.help)}</a><a class="btn btn-ghost" href="${urlTerminos}">${esc(Q.terms)} →</a></div></div></section>`
}

const OTRAS = ['conductor', 'paradev', 'cursor']
export function renderVs(clave, { lang, esc, url, urlDescargas, urlPrecios }) {
  const V = AUDITORIA[lang].vs, c = V[clave], nombre = c.name
  const lista = items => `<ul class="vs-list">${items.map(i => `<li>${esc(i)}</li>`).join('')}</ul>`
  const filas = c.rows.map(([etiqueta, ellos, kywai]) => `<tr><th scope="row">${esc(etiqueta)}</th><td>${esc(terminar(lang, ellos))}</td><td>${esc(terminar(lang, kywai))}</td></tr>`).join('')
  const otras = OTRAS.filter(o => o !== clave).map(o => `<a class="text-link" href="${url('vs-' + o)}">${esc(V[o].title)} →</a>`).join('')
  return `<section class="vs-page"><div class="wrap"><div class="vs-choose"><article><h2>${esc(V.ifThem.replace('%t', nombre))}</h2>${lista(c.them)}</article><article class="vs-kywai"><h2>${esc(V.ifKywai)}</h2>${lista(c.kywai)}</article></div>`
    + `<h2>${esc(V.facts)}</h2><div class="compare-scroll" role="region" aria-label="${esc(V.facts)}" tabindex="0"><table class="compare-table vs-table"><thead><tr><td></td><th scope="col">${esc(nombre)}</th><th scope="col">kywai</th></tr></thead><tbody>${filas}</tbody></table></div>`
    + `<p class="compare-note">${esc(V.last.replace('%d', FECHA_COMPARACION[lang]))}</p><div class="ctas"><a class="btn btn-primary" href="${urlDescargas}">${esc(V.cta)} →</a><a class="btn btn-ghost" href="${urlPrecios}">${esc(V.ctaPricing)}</a></div>`
    + `<div class="vs-otras"><h2>${esc(V.others)}</h2>${otras}</div></div></section>`
}

export function renderAcerca({ lang, esc, base, urlActualizaciones }) {
  const A = AUDITORIA[lang].about
  const historia = texto(FUNDADOR.historia, lang).split(/\n{2,}/).filter(Boolean)
  return `<section class="about-page"><div class="wrap about-layout">${FUNDADOR.foto ? `<img class="about-foto" src="${base}assets/fundador/${esc(FUNDADOR.foto)}" alt="${esc(FUNDADOR.nombre)}" width="240" height="240">` : ''}<div>${historia.map(p => `<p>${esc(p)}</p>`).join('')}<p>${esc(A.cadence)} <a href="${urlActualizaciones}">→</a></p><div class="ctas"><a class="btn btn-ghost" href="https://github.com/Yiku21/kywai">${esc(A.github)} ↗</a><a class="btn btn-ghost" href="https://ko-fi.com/yilsander">${esc(A.support)} ↗</a></div></div></div></section>`
}

// Datos estructurados de cada página, en un solo grafo con la Organización.
export function grafoJson({ sitio, dir, idioma, esInicio, id, title, description, release, pricing, AUD }) {
  const org = ORGANIZACION(sitio), grafo = [org]
  // En la portada el producto se llama «kywai» (no el título largo de la página): así Google asocia el nombre kywai con kywai.app y no con otras marcas parecidas (kywai.com es otra empresa).
  const pagina = { '@type': esInicio ? 'SoftwareApplication' : 'WebPage', name: esInicio ? 'kywai' : title, url: sitio + dir, description, inLanguage: idioma.hreflang }
  if (esInicio) grafo.push({ '@type': 'WebSite', '@id': sitio + '#sitio', name: 'kywai', alternateName: ['kywai.app', 'kywai AI'], url: sitio, inLanguage: idioma.hreflang, publisher: { '@id': org['@id'] } })
  if (esInicio) Object.assign(pagina, { applicationCategory: 'DeveloperApplication', operatingSystem: 'Windows, macOS, Linux, Android', license: 'https://github.com/Yiku21/kywai/blob/master/LICENSE', isAccessibleForFree: true, downloadUrl: release, codeRepository: 'https://github.com/Yiku21/kywai', publisher: { '@id': org['@id'] } })
  else pagina.isPartOf = { '@id': org['@id'] }
  const faq = lista => ({ '@type': 'FAQPage', mainEntity: lista.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) })
  if (id === 'precios') {
    const oferta = (name, precio, descripcion) => ({ '@type': 'Offer', name, price: precio, priceCurrency: 'USD', description: descripcion, url: sitio + dir, availability: 'https://schema.org/InStock', ...(precio === '0' ? {} : { priceSpecification: { '@type': 'UnitPriceSpecification', price: precio, priceCurrency: 'USD', unitCode: 'MON', referenceQuantity: { '@type': 'QuantitativeValue', value: 1, unitCode: 'MON' } } }) })
    grafo.push({ '@type': 'SoftwareApplication', name: 'kywai', applicationCategory: 'DeveloperApplication', operatingSystem: 'Windows, macOS, Linux, Android', url: sitio, publisher: { '@id': org['@id'] },
      offers: [oferta(`${pricing.self} (${pricing.free})`, '0', pricing.selfBody), oferta('Cloud', '10', pricing.cloudBody), oferta('Pro', '25', pricing.proBody), oferta('Pro Max', '50', pricing.maxBody)] })
    grafo.push(faq(AUD.pricing.faq))
  }
  if (esInicio) grafo.push(faq([[AUD.home.obj1q, AUD.home.obj1a], [AUD.home.obj2q, AUD.home.obj2a], [AUD.home.obj3q, AUD.home.obj3a]]))
  grafo.push(pagina)
  return { '@context': 'https://schema.org', '@graph': grafo }
}

export function llmsTxt({ sitio, agentes, paginas }) {
  const l = id => sitio + paginas[id]
  return `# kywai

> kywai is a multi-agent orchestration workspace for developers. It runs Claude Code, Codex, Gemini and local models (Ollama, LM Studio) in parallel from one project, splits a request between the agents that do each part best, has a second agent review the result and lets you see and undo every change. It runs on your own computer or in a kywai Cloud space.

kywai is built for solo developers and small teams. The desktop app (Windows, macOS, Linux) is free forever and uses your own AI subscriptions and keys. Órbita is the Android companion app; an iPhone beta is in TestFlight. The site is available in English, Spanish, Portuguese, French, Chinese and Hindi.

## Pricing (USD, flat per account, not per seat)

- Self-hosted desktop app: free forever.
- Cloud: $10 a month, with 7 days free (400 kywai credits a month, 3 agents at once).
- Pro: $25 a month (2,000 credits, 6 agents at once, shared projects with up to 5 friends).
- Pro Max: $50 a month (5,000 credits, 10 agents at once, shared projects with up to 15 people).
- Unlimited AI usage is not included in any plan: your own AI subscriptions and API usage are paid to your providers.

## Pages

- [How it works](${l('como')}): a task, a coordinator that splits it, parallel agents, a second-opinion review.
- [Features](${l('funciones')}): everything kywai can do.
- [Agents](${l('agentes')}): the ${agentes} compatible agents.
- [Connectors](${l('conectores')}): services and apps your agents can use.
- [Pricing](${l('precios')}): the four plans side by side, with questions and answers.
- [Cancellation and refunds](${l('reembolsos')}): how to cancel yourself in My account and what is refunded.
- [Download](${l('descargas')}): installers for Windows, macOS, Linux and Android.
- [Updates](${l('actualizaciones')}): every release with its notes, newest first.
- [Guides](${l('guias')}) and [Help](${l('ayuda')}).

## Comparisons

- [kywai vs Conductor](${l('vs-conductor')})
- [kywai vs Paradev](${l('vs-paradev')})
- [kywai vs Cursor](${l('vs-cursor')})

## Source

- [Source code and releases on GitHub](https://github.com/Yiku21/kywai)
`
}
