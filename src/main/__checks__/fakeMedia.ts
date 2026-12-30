// Archivos de mentira para las pruebas, mínimos pero ENTEROS. Lo que el estudio entrega se comprueba en el disco antes
// de darlo por hecho (studioCheck.ts), así que un «vídeo» que solo dice 'mp4' ya no pasa por vídeo: los dobles de las
// pruebas tienen que dejar algo que se pueda abrir, igual que los programas de verdad.

function box(type: string, body: Buffer): Buffer {
  const head = Buffer.alloc(8)
  head.writeUInt32BE(8 + body.length, 0)
  head.write(type, 4, 'latin1')
  return Buffer.concat([head, body])
}

/** Un MP4 con sus tres cajas (ftyp, mdat y el índice «moov»). `size`: lo que debe pesar en total, para probar subidas a trozos. */
export function fakeMp4(size = 0): Buffer {
  const ftyp = box('ftyp', Buffer.from('isom0000'))
  const moov = box('moov', Buffer.alloc(64))
  const fill = Math.max(16, size - ftyp.length - moov.length - 8)
  return Buffer.concat([ftyp, box('mdat', Buffer.alloc(fill, 7)), moov])
}

/** Un PNG de 2×2: la firma, la cabecera con sus medidas y algo de relleno. */
export const FAKE_PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]), Buffer.from('IHDR'), Buffer.from([0, 0, 0, 2, 0, 0, 0, 2, 8, 6, 0, 0, 0]), Buffer.alloc(16)])

/** Un PNG de las medidas que se digan (solo la cabecera y relleno): para lo que mira cuánto mide una imagen. */
export function fakePng(w: number, h: number): Buffer {
  const size = Buffer.alloc(8)
  size.writeUInt32BE(w, 0)
  size.writeUInt32BE(h, 4)
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]), Buffer.from('IHDR'), size, Buffer.from([8, 6, 0, 0, 0]), Buffer.alloc(16)])
}

/** El principio de un JPEG. */
export const FAKE_JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64)])
