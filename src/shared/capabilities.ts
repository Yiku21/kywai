/**
 * «¿Se puede aquí?»: una sola tabla de lo que este equipo puede hacer AHORA, que leen igual quien coordina y la app.
 *
 * Lo pidió el equipo (21 nov 2026): quien coordina aceptaba encargos que aquí no podían salir (un estilo de película en la
 * nube, una imagen «de calidad» con solo el motor gratis) porque lo que se puede vivía en reglas sueltas de su guía,
 * escritas a mano y sin mirar el equipo. Aquí se parte de hechos que kywai comprueba en el momento (CapFacts: qué voz
 * hay, si es kywai cloud, si hay un equipo conectado…) y sale una fila por capacidad con su estado y con qué ofrecer
 * cuando no se puede. (Las filas de imágenes y vídeo se quitaron el 15 dic 2026 con el estudio: kywai-marketing.)
 *
 *   yes      se puede aquí y ahora
 *   draft    se puede, pero solo en calidad de borrador (se dice y se ofrece cómo tener calidad)
 *   install  falta instalar o encender algo (se ofrece instalarlo, o se instala solo)
 *   ask      se puede, pidiendo permiso al usuario antes
 *   device   aquí no, pero sí en el equipo del usuario que está conectado (se ofrece hacerlo allí)
 *   no       no se puede (se dice claro y se ofrece lo más cercano)
 *
 * capabilityPrompt lo pone en el encargo de quien coordina (en español, como el resto de su encargo) y
 * capabilityMarkdown lo enseña en el chat con «/puedo» (en el idioma del usuario). Los hechos los reúne
 * src/main/capabilityFacts.ts.
 */

export type CapId = 'voice' | 'computer' | 'install' | 'local' | 'colab'
export type CapState = 'yes' | 'draft' | 'install' | 'ask' | 'device' | 'no'

/** Lo que kywai ha comprobado de este equipo. */
export interface CapFacts {
  /** kywai cloud: un espacio en la nube con 2 CPU, 2 GB, sin tarjeta gráfica ni pantalla. */
  cloud: boolean
  /** Permisos de los agentes: instalar y usar internet (full), preguntando antes (ask) o no (limited). */
  access: 'full' | 'ask' | 'limited'
  /** Con qué voz se lee en voz alta y se mandan notas de voz; null: con ninguna. */
  voice: 'voicebox' | 'gemini' | 'kokoro' | 'system' | null
  /** kywai puede manejar la pantalla y las apps de este equipo (en kywai cloud: de un equipo conectado). */
  computer: boolean
  /** kywai cloud: los equipos con «Ratón y teclado» encendido («PC-Salon (Windows)»), el que se usa primero. */
  computerPcs?: string[]
  /** kywai cloud: de ellos, desde el que escribe ahora el usuario (con la app de escritorio). */
  computerHere?: string
  /**
   * Modelos locales (Ollama, LM Studio…): 'on' hay uno respondiendo, 'off' hay uno configurado pero no responde
   * (su programa cerrado o, en la nube, el equipo que lo presta apagado), 'none' no hay ninguno.
   */
  local: 'on' | 'off' | 'none'
  /** kywai Colab (pizarras colaborativas) disponible: los agentes tienen las herramientas colab_*. Sin dato, no se dice nada. */
  colab?: boolean
}

/** Un texto en español con sus huecos; se traduce al enseñarlo. */
export interface CapText {
  text: string
  vars?: Record<string, string | number>
}

export interface CapRow {
  id: CapId
  state: CapState
  /** Qué es («Dibujar imágenes nuevas»). */
  label: string
  /** Con qué, o por qué no. */
  how: CapText
  /** Qué ofrecer al usuario cuando no es un «sí» sin más (para quien coordina). */
  offer?: CapText
  /** Lo mismo dicho al usuario, en una frase, para «/puedo». */
  hint?: string
}

const m = (text: string, vars?: CapText['vars']): CapText => (vars ? { text, vars } : { text })

const VOICE_ENGINE: Record<NonNullable<CapFacts['voice']>, string> = { voicebox: 'Voicebox', gemini: 'Gemini', kokoro: 'Kokoro', system: 'la voz del sistema' }

function voiceRow(f: CapFacts): CapRow {
  const label = 'Voz y lectura en voz alta'
  if (f.voice) return { id: 'voice', state: 'yes', label, how: m('con {engine}', { engine: VOICE_ENGINE[f.voice] }) }
  return {
    id: 'voice',
    state: f.cloud ? 'no' : 'install',
    label,
    how: m('no hay ninguna voz lista'),
    offer: f.cloud ? m('Dilo claro: las respuestas saldrían solo en texto.') : m('Di que las voces gratis sin internet (KittenTTS y Piper) se instalan solas la primera vez que lea algo en voz alta.'),
    ...(f.cloud ? {} : { hint: 'Las voces gratis sin internet se instalan solas la primera vez que lea algo en voz alta.' })
  }
}

function computerRow(f: CapFacts): CapRow {
  const label = 'Manejar las apps y la pantalla del equipo'
  if (f.computer && f.cloud && f.computerPcs?.length) {
    const list = f.computerPcs.join(', ')
    return {
      id: 'computer',
      state: 'yes',
      label,
      how: f.computerHere
        ? m('en los equipos conectados ({list}); por defecto en {here}, desde el que escribe el usuario, y en otro si lo nombra (argumento «equipo»)', { list, here: f.computerHere })
        : m('en los equipos conectados ({list}); el usuario escribe desde el navegador o el móvil: por defecto en {first}, y en otro si lo nombra (argumento «equipo»)', { list, first: f.computerPcs[0] })
    }
  }
  if (f.computer) return { id: 'computer', state: 'yes', label, how: m('en este equipo (en Mac pide Accesibilidad y Grabación de pantalla la primera vez)') }
  if (f.cloud)
    return {
      id: 'computer',
      state: 'no',
      label,
      how: m('ningún equipo del usuario tiene «Ratón y teclado» encendido'),
      offer: m('Dile que abra la app de escritorio de kywai en el equipo que quiere usar y encienda «Conectar kywai cloud con este PC» (⚙ → Ajustes → Este PC); mientras, se puede hacer en su navegador con el navegador de kywai.'),
      hint: 'Abre la app de escritorio en tu equipo y enciende «Conectar kywai cloud con este PC» en ⚙ → Ajustes → Este PC.'
    }
  return {
    id: 'computer',
    state: 'no',
    label,
    how: m('este equipo no tiene escritorio a la vista'),
    offer: m('Dilo claro y ofrece lo que sí se puede: hacerlo en su navegador con el navegador de kywai, o con la app de escritorio en su equipo.'),
    hint: 'Sí puede usar webs con el navegador de kywai, o manejar tus apps desde la app de escritorio en tu equipo.'
  }
}

function installRow(f: CapFacts): CapRow {
  const label = 'Instalar herramientas y usar internet'
  if (f.access === 'full') return { id: 'install', state: 'yes', label, how: m('los agentes tienen acceso completo') }
  if (f.access === 'ask') return { id: 'install', state: 'ask', label, how: m('los agentes preguntan antes de instalar o salir a internet'), offer: m('Di que le llegará la pregunta y que el trabajo espera su respuesta.'), hint: 'Te llegará la pregunta y el trabajo espera tu respuesta.' }
  return {
    id: 'install',
    state: 'no',
    label,
    how: m('los agentes no tienen permiso para instalar ni usar internet'),
    offer: m('Si la tarea lo necesita, dilo antes de empezar y ofrece activarlo en ⚙ → Ajustes → «Permisos de los agentes».'),
    hint: 'Se activa en ⚙ → Ajustes → «Permisos de los agentes».'
  }
}

function localRow(f: CapFacts): CapRow | null {
  const label = 'Modelos locales (Ollama, LM Studio)'
  if (f.local === 'none') return null
  if (f.local === 'on') return { id: 'local', state: 'yes', label, how: f.cloud ? m('prestados por el PC conectado, que está encendido') : m('en este equipo') }
  return {
    id: 'local',
    state: 'install',
    label,
    how: f.cloud ? m('el equipo que los presta está apagado o sin kywai abierto') : m('Ollama o LM Studio no está abierto'),
    offer: f.cloud ? m('Reparte a otro agente y di que abra kywai en su ordenador y pulse «Usar los modelos de este ordenador» (Modelos → Modelos locales).') : m('Reparte a otro agente y di que abra Ollama o LM Studio.'),
    hint: f.cloud ? 'Abre kywai en tu ordenador y pulsa «Usar los modelos de este ordenador» en Modelos → Modelos locales.' : 'Abre Ollama o LM Studio.'
  }
}

function colabRow(f: CapFacts): CapRow | null {
  if (f.colab === undefined) return null
  const label = 'Escribir en una pizarra de kywai Colab'
  if (!f.colab) {
    return {
      id: 'colab',
      state: 'no',
      label,
      how: m('kywai Colab es de kywai Cloud y este equipo no está conectado a su servicio'),
      offer: m('Dilo claro: aquí no se puede escribir en una pizarra de kywai Colab.'),
      hint: 'kywai Colab es de kywai Cloud.'
    }
  }
  return {
    id: 'colab',
    state: 'yes',
    label,
    how: m('los agentes tienen las herramientas colab_pizarras, colab_pizarra_leer, colab_objetos_crear, colab_marco_crear y más: escriben ellos mismos en la pizarra y el usuario lo ve aparecer en vivo'),
    offer: m('«kywai Colab», «la pizarra» o «la pizarra Kywai» son SIEMPRE las pizarras de kywai Colab (herramientas colab_*), nunca Miro, Notion ni otra app aunque tengan un tablero con el mismo nombre: ante un nombre ambiguo gana la pizarra de Colab. Si piden algo en una pizarra de kywai Colab (notas, diagramas, tablas, resúmenes, ordenar), responde PLAN y reparte la tarea a un agente para que lo escriba él en la pizarra con esas herramientas, con el ID de la pizarra que viene en el mensaje. NUNCA digas que no hay herramienta ni le pidas al usuario que lo pegue a mano. Si piden un texto largo (informe, resumen, plan, notas) o «todo junto en una página», que use colab_documento_crear: UN papel blanco con títulos, listas y negritas, nunca partido en tarjetas ni notas. Para ORDENAR lo que ya hay que lo agrupe por temas con colab_documentos_crear (un documento por tema, mismo ancho, en rejilla, borrando las tarjetas que ya quedaron dentro con «reemplaza»). Nunca notas ni tarjetas pequeñas ajustadas a su texto ni de tamaños distintos. Para estados o listas de cosas que use colab_tablero_crear (UN marco con título por tema y dentro FICHAS grandes del mismo tamaño en columnas, cada una con título, línea gris, detalle y campos con información real, como el tablero de Miro del equipo; nunca partas un tema en varios marcos como «Ideas (1/2)»: el marco se agranda; y con el mismo nombre de sección que un marco viejo lo sustituye en su sitio sin duplicar ni poner nada encima). Para añadir una cosa nueva a un marco que ya existe, colab_tarjeta_crear (mismo formato y tamaño): nunca una nota suelta ni una lista dentro de un marco, aunque el cambio sea pequeño, y para el registro de un proyecto colab_documentos_crear en modo «fichas»; no un muro de notas ni tarjetas sueltas de colores con texto largo. La COMPOSICIÓN la decide el agente solo, sin que el usuario tenga que explicarla: si le piden «ponlo en Colab» o le pasan un archivo, que lo lea entero, vea qué es (lista de tareas o estados, registro de un proyecto, informe largo, ideas sueltas, comparación, pasos) y elija él la mejor forma, como lo haría alguien que maqueta bien un tablero de Miro: lo importante arriba y destacado, cada tema en su marco, estados con «**Estado:** Hecho / En marcha / Esperando / Fallo / Idea» (salen en su color), lo que falta o un aviso con «**Pendiente:** …» o «**Nota:** …» (sale como pósit amarillo), los enlaces como [texto](https://…) (se pueden pulsar) y nunca un muro de texto negro en una lista. Y NUNCA uses el control del ordenador (ratón, teclado, pantalla) para esto: solo las herramientas colab_*, que escriben dentro de la app con el cursor del agente a la vista.'),
    hint: 'Pídeselo a kywai: sus agentes escriben directamente en la pizarra.'
  }
}

/** La tabla: una fila por capacidad, en el orden en que se enseña. */
export function capabilityTable(f: CapFacts): CapRow[] {
  return [voiceRow(f), computerRow(f), installRow(f), localRow(f), colabRow(f)].filter((r): r is CapRow => !!r)
}

const fill = (c: CapText): string => c.text.replace(/\{(\w+)\}/g, (_, k: string) => String(c.vars?.[k] ?? `{${k}}`))

const STATE_ES: Record<CapState, string> = { yes: 'SÍ', draft: 'SOLO BORRADOR', install: 'FALTA INSTALAR O ENCENDER', ask: 'SÍ, PREGUNTANDO ANTES', device: 'AQUÍ NO; SÍ EN SU EQUIPO', no: 'NO' }

/**
 * La tabla para el encargo de quien coordina (en español), con la regla de qué hacer en cada estado. Va entera: son
 * pocas líneas y es lo que le impide aceptar lo que no puede salir.
 */
export function capabilityPrompt(rows: CapRow[]): string[] {
  if (!rows.length) return []
  return [
    '',
    '## Qué se puede hacer AQUÍ y AHORA (kywai lo acaba de comprobar en este equipo)',
    ...rows.map((r) => `- ${r.label}: ${STATE_ES[r.state]}, ${fill(r.how)}.${r.offer ? ` ${fill(r.offer)}` : ''}`),
    'Antes de aceptar un encargo, mira esta tabla y dilo en "reply" cuando no sea un «SÍ» sin más: con «SOLO BORRADOR», hazlo y avisa de que es un borrador; con «FALTA INSTALAR O ENCENDER», si un agente puede instalarlo o encenderlo aquí, encárgalo ya sin preguntar, y si no, di qué falta; con «AQUÍ NO; SÍ EN SU EQUIPO», ofrece hacerlo allí; con «NO», dilo claro y ofrece lo más cercano que sí se puede. Nunca aceptes ni prometas lo que aquí pone que no se puede, y no digas que no se puede lo que aquí pone que sí. Esta tabla manda sobre cualquier regla general de más abajo que diga otra cosa.'
  ]
}

/**
 * La misma tabla en corto, para la respuesta al momento: ahí no se reparte ni se hace nada, así que lo que se puede va
 * sin sus instrucciones (la fila de kywai Colab llevaba ella sola 3 000 letras en cada mensaje). Lo que no se puede
 * conserva qué ofrecer.
 */
export function capabilityShort(rows: CapRow[]): string[] {
  if (!rows.length) return []
  return [
    '',
    '## Qué se puede hacer AQUÍ y AHORA (kywai lo acaba de comprobar en este equipo)',
    ...rows.map((r) => (r.state === 'yes' ? `- ${r.label}: ${STATE_ES[r.state]}.` : `- ${r.label}: ${STATE_ES[r.state]}, ${fill(r.how)}.${r.offer ? ` ${fill(r.offer)}` : ''}`)),
    'Nunca aceptes ni prometas lo que aquí pone que no se puede, ni digas que no se puede lo que pone que sí (hacerlo es PLAN).'
  ]
}

const MARK: Record<CapState, string> = { yes: '✅', draft: '🟡', install: '⬇️', ask: '🟡', device: '💻', no: '⛔' }
const STATE_LABEL: Record<CapState, string> = {
  yes: 'Sí',
  draft: 'Solo borrador',
  install: 'Falta instalar o encender algo',
  ask: 'Sí, preguntándote antes',
  device: 'Aquí no; sí en tu equipo',
  no: 'Aquí no'
}

/** La tabla para el chat, en el idioma del usuario (`t` traduce cada texto). */
export function capabilityMarkdown(rows: CapRow[], t: (text: string, vars?: Record<string, string | number>) => string): string {
  const lines = rows.map((r) => {
    // Los nombres de motor que son una frase («la voz del sistema») también se traducen.
    const vars = r.how.vars && Object.fromEntries(Object.entries(r.how.vars).map(([k, v]) => [k, typeof v === 'string' ? t(v) : v]))
    return `- ${MARK[r.state]} **${t(r.label)}**: ${t(STATE_LABEL[r.state])}, ${t(r.how.text, vars)}.${r.hint ? ` ${t(r.hint)}` : ''}`
  })
  return [t('**Qué se puede hacer aquí ahora** (kywai lo acaba de comprobar en este equipo)'), '', ...lines].join('\n')
}

/** «/puedo» (o «¿qué se puede hacer aquí?»): la tabla sale al momento, sin gastar ningún modelo. */
export function wantsCapabilities(text: string): boolean {
  const s = text.trim()
  return /^\/(puedo|puedes|se-?puede|capacidades|can)(\s|$)/i.test(s) || /^¿?\s*qu[eé] (se puede|puedes|puedo) hacer aqu[ií]( ahora)?\s*\??$/i.test(s)
}
