// «/imprimir3d»: una pieza para imprimir en 3D a partir de una foto, un boceto o una descripción («soporte para el
// móvil de 80 mm», «tapa para este bote» con la foto). Sale de un reel que convertía fotos en piezas imprimibles; kywai
// lo hace con sus agentes y con CAD de verdad (sólidos paramétricos con build123d o CadQuery, como text-to-cad), no
// con una malla adivinada: así las medidas son exactas y la pieza se puede cambiar después.
// La orden va directa a un agente (sendDirect en orchestrator.ts) con el encargo que arma print3dPrompt.

export const PRINT_MATERIALS = ['PLA', 'PETG', 'ABS', 'TPU', 'ASA', 'resina'] as const
export type PrintMaterial = (typeof PRINT_MATERIALS)[number]

export interface Print3dRequest {
  /** Lo que el usuario cuenta de la pieza (puede estar vacío si adjunta una foto). */
  what: string
  /** Medida principal pedida, en milímetros (la más larga de la pieza), si la dijo. */
  sizeMm?: number
  material: PrintMaterial
}

const SIZE_RE = /(?:^|\s)(\d{1,4}(?:[.,]\d{1,2})?)\s*(mm|cm|mil[ií]metros?|cent[ií]metros?)(?=\s|$|[,.;])/i
const MATERIAL_RE = /(?:^|\s)(?:en\s+)?(pla|petg|abs|tpu|asa|resina|resin)(?=\s|$|[,.;])/i

/** «/imprimir3d [80 mm] [PETG] qué pieza». null si no es la orden. */
export function parsePrint3dRequest(text: string): Print3dRequest | null {
  const m = /^\/(?:imprimir3d|imprimir-3d|impresion3d|impresión3d|pieza3d|pieza-3d|print3d|stl)(?=\s|$)([\s\S]*)$/i.exec(text.trim())
  if (!m) return null
  let rest = ` ${m[1].trim()} `
  let sizeMm: number | undefined
  const s = SIZE_RE.exec(rest)
  if (s) {
    const n = Number(s[1].replace(',', '.')) * (/^c/i.test(s[2]) ? 10 : 1)
    if (n >= 1 && n <= 1000) sizeMm = Math.round(n * 10) / 10
    rest = rest.replace(s[0], ' ')
  }
  let material: PrintMaterial = 'PLA'
  const mat = MATERIAL_RE.exec(rest)
  if (mat) {
    const w = mat[1].toLowerCase()
    material = w === 'resina' || w === 'resin' ? 'resina' : (w.toUpperCase() as PrintMaterial)
    rest = rest.replace(mat[0], ' ')
  }
  return { what: rest.replace(/\s{2,}/g, ' ').trim(), ...(sizeMm ? { sizeMm } : {}), material }
}

/** Nombre de carpeta a partir de lo que se pidió («soporte para el móvil» → soporte-para-el-movil). */
export function print3dSlug(what: string): string {
  const s = what
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .split('-')
    .slice(0, 5)
    .join('-')
  return s || 'pieza'
}

/** El encargo para el agente. `lang`: el idioma en que contesta al usuario. */
export function print3dPrompt(req: Print3dRequest, input: { attachments: string[]; lang: string; stamp: string }): string {
  const dir = `piezas3d/${print3dSlug(req.what || input.attachments[0]?.replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '') || '')}-${input.stamp}`
  const resin = req.material === 'resina'
  return [
    'Diseña una pieza para imprimir en 3D, lista para el laminador (Cura, PrusaSlicer, Bambu Studio u Orca).',
    req.what ? `La pieza: ${req.what}` : 'La pieza: la de las fotos o bocetos adjuntos.',
    ...(input.attachments.length ? [`Archivos adjuntos (ábrelos y míralos antes de empezar): ${input.attachments.join(', ')}`] : []),
    req.sizeMm ? `Medida principal: ${req.sizeMm} mm (la dimensión más larga de la pieza, salvo que el texto diga otra cosa).` : 'Medidas: las que diga el usuario; si no dice ninguna, elige unas razonables para su uso y dilas.',
    `Material: ${req.material}${resin ? ' (impresora de resina)' : ' (impresora de filamento FDM, boquilla de 0,4 mm)'}.`,
    '',
    'Cómo hacerlo:',
    '1. Mira bien las fotos: qué es, para qué sirve y dónde encaja. Si hay algo de referencia en la foto (una moneda, una regla, una mano, un objeto conocido), úsalo para estimar las medidas y di cuánto te fías. Si una medida es crítica para que encaje y no se puede saber, elige una, ponla como parámetro al principio del script y dilo en la respuesta.',
    '2. Modela la pieza como un sólido CAD paramétrico en Python con build123d (pip install build123d) o, si no se puede, con CadQuery; si no hay ninguno, con OpenSCAD. Nada de mallas adivinadas: todas las medidas en milímetros como variables con nombre al principio del script, para cambiarlas y volver a generar.',
    resin
      ? '3. Diseño para resina: paredes de 1,5 mm o más, agujeros de vaciado si la pieza es hueca, sin ventosas (zonas cerradas) y orientada para que necesite pocos soportes.'
      : '3. Diseño para FDM: paredes de 1,6 mm o más (4 líneas), voladizos de 45° como mucho o con chaflán en vez de redondeo hacia abajo, la cara más grande y plana abajo, holgura de 0,2–0,3 mm donde algo tenga que encajar, agujeros para tornillos medidos (M3: 3,2 mm) y nada más pequeño que 0,8 mm.',
    '4. Comprueba la pieza con código antes de entregarla: que el sólido sea válido y estanco (cerrado, sin caras sueltas), sus medidas reales (caja que la contiene) y su volumen. Con la malla (trimesh), que sea watertight. Si algo falla, arréglalo y vuelve a comprobar.',
    '5. Haz una vista previa: renderiza la pieza desde 4 ángulos (frente, lado, arriba e isométrica) en una sola imagen con fondo claro, con la medida de la caja escrita (trimesh + matplotlib, o Blender en segundo plano si lo hay). Mírala: si no se parece a lo que se pidió o a la foto, corrige el modelo.',
    '',
    `Entrega en la carpeta ${dir}/ del proyecto:`,
    '- pieza.step: el sólido CAD (para abrirlo y cambiarlo en FreeCAD, Fusion u Onshape). Si usaste OpenSCAD, pieza.scad en su lugar.',
    '- pieza.stl y pieza.3mf: para el laminador (en milímetros y ya orientada para imprimir).',
    '- modelo.py (o pieza.scad): el script con las medidas como parámetros al principio.',
    '- vistas.png: la vista previa de 4 ángulos.',
    `- LEEME.md: qué es, medidas finales, medidas que supusiste, y cómo imprimirla en ${req.material} (orientación, altura de capa, relleno, paredes, si necesita soportes o borde, temperatura orientativa y tiempo aproximado si lo puedes estimar).`,
    '',
    'Reglas: no copies piezas con derechos de otros ni marcas o logos salvo que el usuario diga que son suyos; nada de armas ni piezas de armas; no subas nada a ningún sitio.',
    `Al terminar, contesta al usuario en ${input.lang}, en pocas líneas: qué pieza hiciste, sus medidas, qué supusiste, cómo imprimirla y dónde está cada archivo. Si algo no se pudo (por ejemplo, una medida que no se ve en la foto), dilo claro.`
  ].join('\n')
}
