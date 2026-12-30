// @vitest-environment node
// Comprobador de entregas: lo que la respuesta dice haber entregado frente a lo que hay en el disco.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { DELIVERABLE_DIRS, deliveryClaims, deliveryFixRequest, deliveryLine, deliveryProblems, fileFault } from './deliveryCheck'

const dir = mkdtempSync(join(tmpdir(), 'entregas-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

const file = (name: string, data: Buffer | string): string => {
  const p = join(dir, name)
  mkdirSync(join(p, '..'), { recursive: true })
  writeFileSync(p, data)
  return p
}

/** PNG mínimo válido (cabecera + IHDR de 2×2). */
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]), Buffer.from('IHDR'), Buffer.from([0, 0, 0, 2, 0, 0, 0, 2, 8, 6, 0, 0, 0]), Buffer.alloc(16)])

function box(type: string, body: Buffer): Buffer {
  const h = Buffer.alloc(8)
  h.writeUInt32BE(8 + body.length, 0)
  h.write(type, 4, 'latin1')
  return Buffer.concat([h, body])
}

function wav(samples: number[]): Buffer {
  const data = Buffer.alloc(samples.length * 2)
  samples.forEach((s, i) => data.writeInt16LE(s, i * 2))
  const h = Buffer.alloc(44)
  h.write('RIFF', 0, 'latin1')
  h.writeUInt32LE(36 + data.length, 4)
  h.write('WAVEfmt ', 8, 'latin1')
  h.writeUInt32LE(16, 16)
  h.writeUInt16LE(1, 20)
  h.writeUInt16LE(1, 22)
  h.writeUInt32LE(24000, 24)
  h.writeUInt32LE(48000, 28)
  h.writeUInt16LE(2, 32)
  h.writeUInt16LE(16, 34)
  h.write('data', 36, 'latin1')
  h.writeUInt32LE(data.length, 40)
  return Buffer.concat([h, data])
}

describe('deliveryClaims: lo que la respuesta dice entregar', () => {
  it('saca el archivo que nombra, entre comillas invertidas o suelto', () => {
    expect(deliveryClaims('He guardado el resultado en `artifacts/informe final.pdf`.')).toEqual([expect.objectContaining({ kind: 'document', path: 'artifacts/informe final.pdf' })])
    expect(deliveryClaims('Aquí tienes la imagen: perro-astronauta.png')).toEqual([expect.objectContaining({ kind: 'image', path: 'perro-astronauta.png' })])
    expect(deliveryClaims("I've saved the script to src/tools/build.ts and it runs.")).toEqual([expect.objectContaining({ kind: 'file', path: 'src/tools/build.ts' })])
  })

  it('sin archivo nombrado, se queda con el tipo: imagen, vídeo, audio o un formato', () => {
    expect(deliveryClaims('Aquí tienes otra versión de la imagen, con cuatro patas.')).toEqual([expect.objectContaining({ kind: 'image' })])
    expect(deliveryClaims("Here's the video you asked for.")[0]).toMatchObject({ kind: 'video' })
    expect(deliveryClaims('Te dejo el audio con la narración.')[0]).toMatchObject({ kind: 'audio' })
    expect(deliveryClaims('Voici le PDF.')[0]).toMatchObject({ kind: 'document' })
    expect(deliveryClaims('已生成图片。')[0]).toMatchObject({ kind: 'image' })
  })

  it('no cuenta lo que niega, propone o pregunta', () => {
    expect(deliveryClaims('No pude generar la imagen: no tengo herramienta para dibujar.')).toEqual([])
    expect(deliveryClaims('Si quieres, te dejo el vídeo en otra carpeta.')).toEqual([])
    expect(deliveryClaims('¿Te dejo la imagen en artifacts/logo.png?')).toEqual([])
    expect(deliveryClaims("I couldn't create the PDF because pandoc is missing.")).toEqual([])
    expect(deliveryClaims('Puedes guardar esto en `config.json`.')).toEqual([])
  })

  it('un informe escrito en la propia respuesta no es un archivo', () => {
    expect(deliveryClaims('Aquí tienes el informe:\n\n## Resumen\nTodo en orden.')).toEqual([])
    expect(deliveryClaims('Aquí tienes el resumen de lo que he revisado.')).toEqual([])
  })

  it('no confunde tecnologías ni enlaces con archivos', () => {
    expect(deliveryClaims('He creado la app con Next.js y Three.js.')).toEqual([])
    expect(deliveryClaims('Aquí tienes la imagen: ![perro](https://ejemplo.com/perro.png)')).toEqual([])
    expect(deliveryClaims('He generado el logo:\n\n<svg viewBox="0 0 10 10"><circle r="4"/></svg>')).toEqual([])
  })

  it('no mira dentro de los bloques de código', () => {
    expect(deliveryClaims('Así se usa:\n```\n# aquí tienes salida.png\n```\nNada más.')).toEqual([])
  })
})

describe('fileFault: el archivo es lo que dice ser', () => {
  it('imágenes: válida, vacía y con el contenido de otra cosa', () => {
    expect(fileFault(file('ok.png', PNG))).toBeNull()
    expect(fileFault(file('vacia.png', ''))).toBe('empty')
    expect(fileFault(file('falsa.png', 'esto es texto, no una imagen'))).toBe('broken')
    expect(fileFault(file('foto.jpg', Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0])))).toBeNull()
    expect(fileFault(join(dir, 'no-existe.png'))).toBe('missing')
  })

  it('una imagen de verdad vale aunque su extensión sea de otro formato (el motor dio un JPEG y se guardó como .png)', () => {
    const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(2000)])
    expect(fileFault(file('dibujo.png', jpeg), true)).toBeNull()
    expect(fileFault(file('captura.jpg', PNG), true)).toBeNull()
    expect(fileFault(file('animada.png', Buffer.concat([Buffer.from('RIFF\0\0\0\0WEBPVP8 '), Buffer.alloc(64)])), true)).toBeNull()
    // Un PNG sin medidas, un vídeo o una página de error con nombre de imagen siguen sin valer.
    expect(fileFault(file('cortado.png', PNG.subarray(0, 12)), true)).toBe('broken')
    expect(fileFault(file('error.jpg', '<html><body>502 Bad Gateway</body></html>'), true)).toBe('broken')
    expect(fileFault(file('video.png', Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom0000'), Buffer.alloc(64)])), true)).toBe('broken')
  })

  it('vídeo: entero si tiene «moov» (aunque vaya al final) y roto si el render se cortó', () => {
    const ftyp = box('ftyp', Buffer.from('isom0000'))
    expect(fileFault(file('entero.mp4', Buffer.concat([ftyp, box('mdat', Buffer.alloc(5000)), box('moov', Buffer.alloc(64))])))).toBeNull()
    expect(fileFault(file('rapido.mp4', Buffer.concat([ftyp, box('moov', Buffer.alloc(64)), box('mdat', Buffer.alloc(100))])))).toBeNull()
    // El render se cortó: «mdat» dice medir más de lo que hay y no llegó a escribir el índice.
    const cut = Buffer.concat([ftyp, box('mdat', Buffer.alloc(5000))]).subarray(0, 2000)
    expect(fileFault(file('cortado.mp4', cut))).toBe('broken')
    expect(fileFault(file('texto.mp4', 'no soy un vídeo'))).toBe('broken')
  })

  it('audio: un WAV con voz vale y uno en silencio no', () => {
    expect(fileFault(file('voz.wav', wav([0, 1200, -3000, 800, 0, 5000])))).toBeNull()
    expect(fileFault(file('silencio.wav', wav(new Array(4000).fill(0))))).toBe('silent')
    expect(fileFault(file('sin-datos.wav', wav([])))).toBe('empty')
  })

  it('documentos: PDF y .docx enteros o cortados', () => {
    expect(fileFault(file('ok.pdf', '%PDF-1.7\n1 0 obj\nendobj\n%%EOF\n'))).toBeNull()
    expect(fileFault(file('cortado.pdf', '%PDF-1.7\n1 0 obj'))).toBe('broken')
    const zip = Buffer.concat([Buffer.from([0x50, 0x4b, 3, 4]), Buffer.alloc(40), Buffer.from([0x50, 0x4b, 5, 6]), Buffer.alloc(18)])
    expect(fileFault(file('ok.docx', zip))).toBeNull()
    expect(fileFault(file('cortado.docx', zip.subarray(0, 30)))).toBe('broken')
  })

  it('un archivo de texto vacío solo es un fallo si se dio por entregado', () => {
    const p = file('pkg/__init__.py', '')
    expect(fileFault(p)).toBeNull()
    expect(fileFault(p, true)).toBe('empty')
  })
})

describe('deliveryProblems: lo dicho contra lo hecho', () => {
  const ctx = (changed: string[] = [], all: string[] = []): Parameters<typeof deliveryProblems>[1] => ({
    roots: [dir],
    changed,
    all: () => all,
    isDeliverable: (f) => DELIVERABLE_DIRS.test(relative(dir, f))
  })

  it('dijo que entregaba una imagen y no hay ninguna', async () => {
    expect(await deliveryProblems('Aquí tienes otra versión de la imagen.', ctx())).toEqual([expect.objectContaining({ kind: 'image', fault: 'missing' })])
  })

  it('la imagen que dejó la tarea vale como entrega', async () => {
    expect(await deliveryProblems('Aquí tienes la imagen.', ctx([file('artifacts/imagenes/perro.png', PNG)]))).toEqual([])
  })

  it('nombra un archivo que no existe', async () => {
    const out = await deliveryProblems('He guardado el informe en `artifacts/informe.pdf`.', ctx())
    expect(out).toEqual([expect.objectContaining({ fault: 'missing', path: 'artifacts/informe.pdf' })])
  })

  it('encuentra el archivo por su ruta, por su nombre entre lo cambiado o en el proyecto', async () => {
    const pdf = file('salida/informe.pdf', '%PDF-1.4\n%%EOF')
    expect(await deliveryProblems('He guardado el informe en `salida/informe.pdf`.', ctx())).toEqual([])
    expect(await deliveryProblems('He guardado el informe en informe.pdf.', ctx([pdf]))).toEqual([])
    expect(await deliveryProblems('He guardado el informe en informe.pdf.', ctx([], [pdf]))).toEqual([])
  })

  it('el archivo existe pero está vacío o roto', async () => {
    file('artifacts/video.mp4', '')
    expect(await deliveryProblems('Aquí tienes el vídeo: artifacts/video.mp4', ctx())).toEqual([expect.objectContaining({ fault: 'empty', path: 'artifacts/video.mp4' })])
    const roto = file('artifacts/roto.png', 'xx')
    expect(await deliveryProblems('Aquí tienes la imagen.', ctx([roto]))).toEqual([expect.objectContaining({ fault: 'broken', path: 'roto.png' })])
  })

  it('también avisa de lo que dejó roto entre los entregables sin nombrarlo', async () => {
    const out = await deliveryProblems('Listo, todo actualizado.', ctx([file('artifacts/corte.mp4', 'xx'), file('artifacts/__init__.py', ''), file('artifacts/bien.png', PNG)]))
    expect(out).toEqual([expect.objectContaining({ kind: 'video', fault: 'broken', path: 'corte.mp4' })])
  })

  it('fuera de los entregables, una imagen rota puede ser a propósito (una prueba del proyecto)', async () => {
    expect(await deliveryProblems('He añadido la prueba con una imagen corrupta.', ctx([file('tests/fixtures/corrupta.png', 'xx')]))).toEqual([])
  })

  it('sin promesas ni archivos, nada que decir', async () => {
    expect(await deliveryProblems('He revisado el código y no hay cambios que hacer.', ctx())).toEqual([])
  })
})

describe('cómo se cuenta', () => {
  it('el aviso nombra al agente y lo que falta', () => {
    const line = deliveryLine([{ kind: 'image', fault: 'missing', quote: 'Aquí tienes la imagen.' }, { kind: 'video', fault: 'broken', path: 'corte.mp4' }], 'Codex')
    expect(line).toContain('Codex')
    expect(line).toContain('una imagen')
    expect(line).toContain('«corte.mp4»')
  })

  it('el encargo de arreglo deja la salida sincera', () => {
    const fix = deliveryFixRequest([{ kind: 'image', fault: 'missing', quote: 'Aquí tienes la imagen.' }], 'artifacts/')
    expect(fix).toContain('una imagen')
    expect(fix).toContain('artifacts/')
    expect(fix).toContain('NO digas que está hecho')
  })
})
