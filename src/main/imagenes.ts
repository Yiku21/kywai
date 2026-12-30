// Imágenes del núcleo (reducir, pasar a JPEG, leer los píxeles) con sharp, que ya
// viene en node_modules con su binario para cada sistema. Todo es asíncrono y devuelve null si la imagen no se puede leer.
type Sharp = typeof import('sharp').default

async function sharp(): Promise<Sharp | null> {
  try {
    const m = (await import('sharp')) as unknown as { default?: Sharp }
    return m.default ?? (m as unknown as Sharp)
  } catch {
    return null
  }
}

/** La imagen como JPEG: `ancho` fija el ancho (sin agrandar); `ladoMax`, el lado mayor. null si no se puede leer. */
export async function aJpeg(entrada: string | Buffer, o: { calidad: number; ancho?: number; ladoMax?: number }): Promise<Buffer | null> {
  const s = await sharp()
  if (!s) return null
  try {
    let img = s(entrada, { failOn: 'none' }).rotate()
    if (o.ancho) img = img.resize({ width: o.ancho, withoutEnlargement: true })
    else if (o.ladoMax) img = img.resize({ width: o.ladoMax, height: o.ladoMax, fit: 'inside', withoutEnlargement: true })
    return await img.flatten({ background: '#ffffff' }).jpeg({ quality: o.calidad }).toBuffer()
  } catch {
    return null
  }
}

/** El PNG reducido a `ancho` de ancho como mucho (sin agrandar). Lanza si no se puede leer. */
export async function aPngEstrecho(png: Buffer, ancho: number): Promise<Buffer> {
  const s = await sharp()
  return s ? s(png).resize({ width: ancho, withoutEnlargement: true }).png().toBuffer() : png
}

/** Los píxeles RGBA de la imagen reducida a `ancho` (la altura, en proporción). null si no se puede leer. */
export async function pixeles(file: string, ancho: number): Promise<{ data: Uint8Array; width: number; height: number } | null> {
  const s = await sharp()
  if (!s) return null
  try {
    const { data, info } = await s(file, { failOn: 'none' }).resize({ width: ancho }).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    return { data: new Uint8Array(data.buffer, data.byteOffset, data.length), width: info.width, height: info.height }
  } catch {
    return null
  }
}

/** Las primeras `alto` filas de unos píxeles RGBA de `ancho` de ancho. */
export function recortarAlto(data: Uint8Array, ancho: number, alto: number): Uint8Array {
  return data.subarray(0, ancho * alto * 4)
}

/** Unos píxeles RGBA como PNG. */
export async function pngDeRgba(data: Uint8Array, width: number, height: number): Promise<Buffer | null> {
  const s = await sharp()
  if (!s) return null
  return s(Buffer.from(data), { raw: { width, height, channels: 4 } }).png().toBuffer()
}

/** «Manos libres», mirar de cerca: recorta una zona de un PNG (base64) y la amplía a `ancho`. PNG en base64, o null. */
export async function recortarPng(png: string, zona: { left: number; top: number; width: number; height: number }, ancho: number): Promise<string | null> {
  const s = await sharp()
  if (!s) return null
  try {
    const out = await s(Buffer.from(png, 'base64'), { failOn: 'none' }).extract(zona).resize({ width: Math.round(ancho), kernel: 'lanczos3' }).png().toBuffer()
    return out.toString('base64')
  } catch {
    return null
  }
}
