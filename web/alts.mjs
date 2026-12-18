// Texto alternativo de las imágenes de marcas y mascotas (auditoría SEO de heycatch, c_image_alt, 1 dic 2026).
// La auditoría cuenta como fallo cualquier <img> con alt="": los logos de agentes y conectores, los peluches de los
// agentes y los iconos de marca salían así. Aquí se rellenan en un solo sitio, en los seis idiomas, a partir del nombre
// que ya tiene cada archivo (el mismo que se ve al lado). comprobarAlts() hace que el build se pare si vuelve a colarse uno vacío.

// Plantillas por idioma: «%n» es el nombre del agente, la marca o el conector.
const PLANTILLAS = {
  en: { logo: '%n logo', peluche: '%n plushie' },
  es: { logo: 'Logotipo de %n', peluche: 'Peluche de %n' },
  pt: { logo: 'Logotipo do %n', peluche: 'Pelúcia do %n' },
  fr: { logo: 'Logo de %n', peluche: 'Peluche %n' },
  zh: { logo: '%n 标志', peluche: '%n 公仔' },
  hi: { logo: '%n का लोगो', peluche: '%n प्लश' },
}

// Escenas y miniaturas que no son un logo ni un peluche.
const ESCENAS = {
  en: { mundo: 'The kywai 3D space, where the agents’ plushies work together' },
  es: { mundo: 'El espacio 3D de kywai, donde los peluches de los agentes trabajan juntos' },
  pt: { mundo: 'O espaço 3D do kywai, onde as pelúcias dos agentes trabalham juntas' },
  fr: { mundo: 'L’espace 3D de kywai, où les peluches des agents travaillent ensemble' },
  zh: { mundo: 'kywai 的 3D 空间，智能体公仔在这里一起工作' },
  hi: { mundo: 'kywai का 3D स्पेस, जहाँ एजेंटों के प्लश मिलकर काम करते हैं' },
}

// Nombres de las marcas de assets/marcas/*.svg (los que no salgan aquí usan el nombre del archivo con mayúscula).
const MARCAS = { github: 'GitHub', perplexity: 'Perplexity', posthog: 'PostHog', gmail: 'Gmail', notion: 'Notion', googledrive: 'Google Drive', googlecalendar: 'Google Calendar', claude: 'Claude', googlegemini: 'Gemini', ollama: 'Ollama', cursor: 'Cursor' }

const mayuscula = s => s.charAt(0).toUpperCase() + s.slice(1)
const escAttr = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/**
 * Devuelve `rellenarAlts(html, lang)`: sustituye cada alt="" por una descripción del archivo (según su carpeta en assets/).
 * peluches: [[id, nombre|null]]; agentes: [[id, nombre]]; composio: [{slug, name}]; modeloLocal: texto de «modelo local» por idioma.
 */
export function crearAlts({ peluches, agentes, composio, modeloLocal }) {
  const nombrePeluche = new Map(peluches), nombreAgente = new Map(agentes), nombreComposio = new Map(composio.map(c => [c.slug, c.name]))
  return function rellenarAlts(html, lang) {
    const P = PLANTILLAS[lang], E = ESCENAS[lang]
    return html.replace(/<img\b[^>]*\balt=""[^>]*>/g, etiqueta => {
      const src = (etiqueta.match(/\bsrc="([^"]+)"/)?.[1] || '').replace(/\?.*$/, '').replace(/^(\.\.\/)+/, '').replace(/^assets\/rediseno\//, 'assets/')
      const [, carpeta, id] = src.match(/^assets\/([^/]+)\/([^/]+?)\.\w+$/) || []
      let alt = ''
      if (src === 'assets/kywai-simbolo.svg') alt = P.logo.replace('%n', 'kywai')
      else if (carpeta === 'peluche') alt = P.peluche.replace('%n', nombrePeluche.get(id) || (nombrePeluche.has(id) ? modeloLocal[lang] : mayuscula(id)))
      else if (carpeta === 'agentes') alt = P.logo.replace('%n', nombreAgente.get(id) || mayuscula(id))
      else if (carpeta === 'composio') alt = P.logo.replace('%n', nombreComposio.get(id) || mayuscula(id))
      else if (carpeta === 'marcas') alt = P.logo.replace('%n', MARCAS[id] || mayuscula(id))
      else if (/^assets\/img\/recorrido\/\w+\/3d\.\w+$/.test(src)) alt = E.mundo
      if (!alt) return etiqueta
      return etiqueta.replace('alt=""', `alt="${escAttr(alt)}"`)
    })
  }
}

/** Fallos de texto alternativo en una página ya generada: todo <img> necesita un alt con texto. */
export function comprobarAlts(paginas) {
  const fallos = []
  for (const [ruta, html] of paginas) {
    const vacias = (html.match(/<img\b[^>]*>/g) || []).filter(i => !/\balt="[^"]+"/.test(i))
    for (const i of vacias.slice(0, 3)) fallos.push(`${ruta}: imagen sin texto alternativo (${(i.match(/\bsrc="([^"]+)"/) || [])[1] || i.slice(0, 80)})`)
  }
  return fallos
}
