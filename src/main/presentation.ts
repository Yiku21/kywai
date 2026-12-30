// «/presentacion»: un PowerPoint de verdad (.pptx nativo y editable: patrones, formas, gráficos y tablas con datos,
// notas del orador) a partir de un tema, de lo que adjuntas (PDF, Word, Excel, Markdown, una web) o de tu plantilla.
//
// Sale de un reel con PPT Master (github.com/hugohe3/ppt-master, MIT), una habilidad que hace presentaciones nativas
// por pasos. Es muy grande (unos 80 MB con sus plantillas), así que no va al catálogo de habilidades: la primera vez
// que se pide, el agente la descarga a «extensiones/ppt-master» del espacio de trabajo y la usa desde ahí; las
// siguientes, la pone al día con un «git pull». El resultado se ve en la vista previa del chat (que ya abre .pptx).
// La orden va directa a un agente (sendDirect en orchestrator.ts) con el encargo que arma presentationPrompt.
import { join } from 'node:path'

export const PPT_MASTER_REPO = 'https://github.com/hugohe3/ppt-master'
/** Dentro de la carpeta «extensiones» del espacio de trabajo (como Ponytail). */
export const PPT_MASTER_DIR = 'ppt-master'

export interface PresentationRequest {
  /** De qué va (puede estar vacío si se adjunta un documento). */
  what: string
  /** «rápida»: menos pasos y sin el plan de diseño completo. */
  quick: boolean
  /** Número de diapositivas pedido, si lo dice («10 diapositivas»). */
  slides?: number
  /** «vertical» (9:16, para móvil) en vez de 16:9. */
  vertical: boolean
}

/** «/presentacion [rápida] [10 diapositivas] [vertical] tema» (también «/presentación», «/ppt», «/diapositivas»…). */
export function parsePresentationRequest(text: string): PresentationRequest | null {
  const m = /^\/(?:presentaci[oó]n|presentaciones|ppt|pptx|diapositivas|slides|deck)(?=\s|$)([\s\S]*)$/i.exec(text.trim())
  if (!m) return null
  let what = m[1].trim().slice(0, 4000)
  let quick = false
  let vertical = false
  let slides: number | undefined
  const q = /(^|\s)(r[aá]pid[ao]|quick)(?=\s|$|[,.:])/i
  if (q.test(what)) {
    quick = true
    what = what.replace(q, ' ')
  }
  const v = /(^|\s)(vertical|9:16)(?=\s|$|[,.:])/i
  if (v.test(what)) {
    vertical = true
    what = what.replace(v, ' ')
  }
  const n = /(^|\s)(\d{1,2})\s*(diapositivas?|slides?|p[aá]ginas?|l[aá]minas?)(?=\s|$|[,.:])/i.exec(what)
  if (n) {
    const count = Number(n[2])
    if (count >= 1 && count <= 60) slides = count
    what = what.replace(n[0], ' ')
  }
  what = what.replace(/\s+/g, ' ').replace(/^[\s,.:—–-]+/, '').trim()
  return { what, quick, vertical, ...(slides ? { slides } : {}) }
}

/** Carpeta de la presentación a partir del tema («Plan de ventas 2027» → plan-de-ventas-2027). */
export function presentationSlug(what: string): string {
  const s = what
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .split('-')
    .slice(0, 6)
    .join('-')
  return s || 'presentacion'
}

/** Dónde vive la habilidad en este equipo. */
export function pptMasterDir(workspaceRoot: string): string {
  return join(workspaceRoot, 'extensiones', PPT_MASTER_DIR)
}

/** El encargo para el agente. */
export function presentationPrompt(
  req: PresentationRequest,
  input: { attachments: string[]; skillRoot: string; lang: string; stamp: string }
): string {
  const name = presentationSlug(req.what || input.attachments[0]?.replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '') || '')
  const dir = `presentaciones/${name}-${input.stamp}`
  const skill = join(input.skillRoot, 'skills', PPT_MASTER_DIR)
  const venv = join(input.skillRoot, '.venv')
  return [
    'Haz una presentación de PowerPoint de verdad (.pptx nativo y editable, no imágenes pegadas) con la habilidad PPT Master (MIT, de Hugo He).',
    '',
    req.what ? `De qué va: ${req.what}` : 'De qué va: lo que hay en los archivos adjuntos.',
    ...(input.attachments.length
      ? [`Archivos adjuntos (el contenido de partida; si uno es un .pptx o .potx y el usuario no dice otra cosa, úsalo como plantilla de marca): ${input.attachments.join(', ')}`]
      : []),
    ...(req.slides ? [`Número de diapositivas: ${req.slides}.`] : []),
    `Formato: ${req.vertical ? 'vertical 9:16 (para verla en el móvil)' : '16:9 apaisado'}.`,
    '',
    '1. La habilidad, en este equipo:',
    `   - Si no existe ${input.skillRoot}, descárgala: git clone --depth 1 ${PPT_MASTER_REPO} "${input.skillRoot}". Si ya existe, ponla al día con git -C "${input.skillRoot}" pull --ff-only (si falla, sigue con la que hay).`,
    `   - Sus dependencias de Python, aparte: si no existe ${venv}, créalo con python3 -m venv "${venv}" e instala ${join(skill, 'requirements.txt')} con su pip. Usa siempre ese Python para sus scripts (en Windows, ${join(venv, 'Scripts', 'python.exe')}).`,
    `   - La habilidad está en ${skill} (SKILL_DIR). Lee su SKILL.md y sigue su «Mandatory Load Order» al pie de la letra, también su comprobación de autoría (attribution_guard.py): si falla, para y dilo.`,
    '',
    '2. La presentación:',
    `   - Ruta: ${req.quick ? 'la ordinaria en modo Quick (el usuario la ha pedido rápida)' : 'la ordinaria por defecto (Default), con su plan de diseño completo: aquí manda la calidad'}. Si hay una plantilla adjunta, la de rellenar plantilla; si lo adjunto es un .pptx para mejorar, Beautify.`,
    '   - Las paradas «⛔ BLOCKING» de la habilidad esperan a una persona, y aquí nadie contesta a mitad de la tarea: decide tú lo más razonable para el tema y para quien la va a ver, apunta cada decisión en NOTAS.md y sigue. Solo para si te falta algo que no puedes suponer (por ejemplo, datos que no están en ningún sitio); entonces pregunta.',
    '   - Nada inventado como si fuera un dato real: cifras, citas y gráficos salen de lo adjunto o de fuentes que cites en las notas del orador; si un número es de ejemplo, que se vea.',
    `   - Todo en ${dir}/ dentro del proyecto: el .pptx final, NOTAS.md y una imagen PNG de la portada (portada.png, para verla rápido). Lo que la habilidad deje como borrador, en ${dir}/trabajo/.`,
    '   - Las imágenes, si hacen falta: las que genere tu propio modelo, ComfyUI si está encendido en este equipo, o fotos libres de derechos citadas. Nada con marcas, caras o logos de otros sin permiso.',
    '   - Antes de terminar, abre el .pptx con python-pptx y comprueba que se lee, cuántas diapositivas tiene y que ningún texto se sale de su caja; arregla lo que falle.',
    '',
    `Responde en ${input.lang}, corto: el título, cuántas diapositivas, las 3 decisiones de diseño más importantes que tomaste y la ruta del .pptx. No la publiques ni la mandes a nadie.`
  ].join('\n')
}
