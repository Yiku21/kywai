// Opciones de voz que se eligen en Ajustes (22 dic 2026; ideas de WhisPrompt): «Tus palabras» (nombres que el oído
// debe reconocer), los estilos con los que se escribe lo que pides hablando y quitar las muletillas. Cada voz guarda las
// suyas: Nia en su perfil (nia.ts) y «Hablar con kywai» en cada equipo (renderer/src/lib/liveVoice.ts).

export type EstiloVozId = 'encargo' | 'codigo' | 'mensaje' | 'informe' | 'correo' | 'traduccion'

/** Los estilos de serie. `nombre`, `hace` y el ejemplo (`dices` → `queda`) se traducen al enseñarlos; `regla` es para el modelo. */
export const ESTILOS_VOZ: readonly { id: EstiloVozId; nombre: string; hace: string; dices: string; queda: string; regla: string }[] = [
  {
    id: 'encargo',
    nombre: 'Encargo claro',
    hace: 'Ordena lo que pides: objetivo, contexto, límites y qué debe salir',
    dices: '«Quiero que la web cargue más rápido, pero no me toques los colores»',
    queda: '«Objetivo: que la web cargue más rápido. Límite: no cambiar los colores.»',
    regla: 'Si pide un trabajo, ordénalo antes de repartirlo o pasarlo: objetivo, contexto, límites y resultado esperado, sin añadir nada que no haya dicho.'
  },
  {
    id: 'codigo',
    nombre: 'Programación',
    hace: 'Usa los nombres técnicos exactos y dice cómo se comprueba',
    dices: '«Lo de guardar en los ajustes no va, arréglalo»',
    queda: '«Arregla el botón Guardar de Ajustes. Compruébalo guardando un cambio y volviendo a entrar.»',
    regla: 'Si pide algo de programación, usa los nombres técnicos exactos, deja claro qué se toca y qué no, y di cómo se comprueba que funciona.'
  },
  {
    id: 'mensaje',
    nombre: 'Mensaje de trabajo',
    hace: 'Mensajes cortos y amables para Slack, Teams o WhatsApp',
    dices: '«Dile a Ana que llego tarde a la reunión»',
    queda: '«Hola, Ana. Voy a llegar un poco tarde a la reunión, ¡perdona!»',
    regla: 'Un mensaje (Slack, Teams, WhatsApp…): corto, amable y natural, con lo importante primero y sin saludos largos.'
  },
  {
    id: 'informe',
    nombre: 'Informe',
    hace: 'Resume qué está hecho, qué falta y qué bloquea',
    dices: '«La portada ya está, pero los precios no porque me faltan los textos»',
    queda: '«Hecho: la portada. Falta: los precios. Bloquea: los textos.»',
    regla: 'Un informe o puesta al día: qué está hecho, qué falta, qué bloquea y el siguiente paso, sin inventar datos.'
  },
  {
    id: 'correo',
    nombre: 'Correo profesional',
    hace: 'Asunto claro, saludo, lo que se pide y despedida',
    dices: '«Escribe a Marta para pasar la cita al jueves»',
    queda: '«Asunto: cambio de cita. Hola, Marta: ¿podemos pasar la cita al jueves? Un saludo.»',
    regla: 'Un correo: asunto claro, saludo, qué se pide o se cuenta en párrafos cortos y despedida, con tono profesional y cercano.'
  },
  {
    id: 'traduccion',
    nombre: 'Traducción',
    hace: 'Traduce con naturalidad, sin cambiar nombres ni cifras',
    dices: '«Dile en inglés que me viene mejor el lunes»',
    queda: '«Monday works better for me.»',
    regla: 'Una traducción: que suene natural en el otro idioma, con el mismo tono y sin cambiar nombres, cifras ni términos técnicos.'
  }
]

/**
 * «Interpretar lo que digo» (22 dic 2026): un filtro que no pasa las palabras tal cual, sino lo que se quiere decir,
 * puesto de la forma que mejor se entienda. Los estilos marcados y la regla propia solo cuentan con esto encendido.
 */
export const REGLA_INTERPRETAR =
  'No copies sus palabras tal como las dijo: entiende qué quiere decir y escríbelo de la forma más clara para quien lo lee. Conserva todos sus datos, límites y dudas, y no añadas nada que no haya dicho.'

export const MAX_PALABRAS = 400
export const MAX_REGLA_PROPIA = 1000

/** Las palabras de la persona, sin repetir y en una línea. El servidor de voz las busca con este mismo encabezado. */
export const PALABRAS_TITULO = 'Nombres y palabras que usa la persona:'

export function listaPalabras(texto: string): string[] {
  const vistas = new Set<string>()
  const out: string[] = []
  let largo = 0
  for (const p of texto.split(/[,;\n]+/).map((x) => x.replace(/\s+/g, ' ').trim().slice(0, 60))) {
    const clave = p.toLowerCase()
    if (!p || vistas.has(clave)) continue
    largo += p.length + 2
    if (largo > MAX_PALABRAS + 2) break
    vistas.add(clave)
    out.push(p)
  }
  return out
}

export function lineaPalabras(texto: string): string | null {
  const l = listaPalabras(texto)
  return l.length ? `${PALABRAS_TITULO} ${l.join(', ')}. Si oyes algo que suena parecido, es eso.` : null
}

export function estilosValidos(ids: unknown): EstiloVozId[] {
  const pedidos = Array.isArray(ids) ? ids : []
  return ESTILOS_VOZ.filter((e) => pedidos.includes(e.id)).map((e) => e.id)
}

/** Las reglas de los estilos elegidos y la propia, una por línea. */
export function reglasEstilos(ids: EstiloVozId[], propia: string): string[] {
  return [...ESTILOS_VOZ.filter((e) => ids.includes(e.id)).map((e) => e.regla), propia.replace(/\s+/g, ' ').trim().slice(0, MAX_REGLA_PROPIA)].filter(Boolean)
}

/** Lo que acompaña a un encargo de «Hablar con kywai» para quien coordina. null si no se ha elegido nada. */
export function notaDeVoz(o: { palabras: string; interpretar: boolean; estilos: EstiloVozId[]; propia: string }): string | null {
  const palabras = lineaPalabras(o.palabras)
  const reglas = o.interpretar ? reglasEstilos(o.estilos, o.propia) : []
  const out = [
    ...(palabras ? [palabras] : []),
    ...(reglas.length ? ['Cómo quiere que se escriba lo que pida (usa solo lo que toque; pásalo a quien lo haga):', ...reglas.map((r) => `- ${r}`)] : [])
  ]
  return out.length ? out.join('\n') : null
}

/** Ruidos que no dicen nada en ningún idioma de kywai. «mm» son milímetros, «um» es «uno» en portugués y «em», «en». */
const RUIDO = /(^|[\s,.;:…¿¡])(?:e+h+m*|e+u+h+|e+r+m+|m{3,}|h+m{2,}|u+h+m*)(?=$|[\s,.;:…?!])[,…]*/giu
/** Palabras que nadie dice dos veces seguidas a propósito («para, para» o «no, no» sí se dicen). */
const TARTAMUDEO = /(?<![\p{L}\p{N}])(el|los|las|del|que|una|con|por|the|of|and|with)(?:[ ,…]+\1)+(?![\p{L}\p{N}])/giu

/** Quita «eh», «mmm» y los tropiezos («el el informe»), sin tocar nada más. Si no queda nada, devuelve lo que había. */
export function sinMuletillas(texto: string): string {
  const limpio = texto
    .replace(RUIDO, '$1')
    .replace(TARTAMUDEO, '$1')
    .replace(/\s+([,.;:?!…])/g, '$1')
    .replace(/([,;:])(?:\s*[,;:])+/g, '$1')
    .replace(/^[\s,.;:…]+/, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!/[\p{L}\p{N}]/u.test(limpio)) return texto
  // Si la frase empezaba en mayúscula por la muletilla, la conserva.
  return /^\p{Lu}/u.test(texto.trim()) ? limpio.charAt(0).toUpperCase() + limpio.slice(1) : limpio
}

/** Los idiomas en los que te puede escuchar la llamada ('' = el de kywai). */
export const IDIOMAS_VOZ = ['es', 'en', 'pt', 'fr', 'zh', 'hi'] as const
export function idiomaVoz(v: unknown): string {
  return (IDIOMAS_VOZ as readonly unknown[]).includes(v) ? (v as string) : ''
}
