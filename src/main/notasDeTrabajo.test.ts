import { describe, expect, it } from 'vitest'
import { cambiarRutas, conNotas, NOTES_DIR, notasDeProceso, reglaSinArchivosDeProceso, rutaDeNota } from './notasDeTrabajo'

const nuevo = (rel: string) => ({ rel, isNew: true })

describe('notasDeProceso', () => {
  it('una revisión de PR (tarea de texto) no deja su informe como entregable', () => {
    expect(notasDeProceso([nuevo('artifacts/pr-review/review-round-1.md')], 'text', 'revisa el PR 12')).toEqual(['artifacts/pr-review/review-round-1.md'])
  })

  it('conectar AWS no deja un README en el chat', () => {
    expect(notasDeProceso([nuevo('artifacts/aws/README.md')], 'text', 'conecta mi cuenta de AWS')).toEqual(['artifacts/aws/README.md'])
  })

  it('si el usuario pide un documento, el .md de una tarea de texto se queda', () => {
    expect(notasDeProceso([nuevo('artifacts/guia.md')], 'text', 'hazme un documento con los pasos')).toEqual([])
    expect(notasDeProceso([nuevo('artifacts/guia.md')], 'text', 'write the README')).toEqual([])
  })

  it('en una tarea de archivo, el resumen que acompaña al resultado es nota; el resultado no', () => {
    const files = [nuevo('artifacts/web/index.html'), nuevo('artifacts/RESUMEN.md'), nuevo('artifacts/web/README.md')]
    expect(notasDeProceso(files, 'file', 'haz una web')).toEqual(['artifacts/RESUMEN.md'])
  })

  it('lo que se pidió con esa palabra o lo que el plan le asignó no se mueve', () => {
    const pptx = [nuevo('artifacts/resumen-ejecutivo.md'), nuevo('artifacts/deck.pptx')]
    expect(notasDeProceso(pptx, 'file', 'Hazme un resumen ejecutivo en markdown y una presentación')).toEqual([])
    const app = [nuevo('artifacts/app/CHANGELOG.md'), nuevo('artifacts/app/index.js')]
    expect(notasDeProceso(app, 'file', 'crea la app con su changelog')).toEqual([])
    const arte = [nuevo('artifacts/estado-del-arte.md'), nuevo('artifacts/refs.bib')]
    expect(notasDeProceso(arte, 'file', 'x', { text: 'Escribe el estado del arte' })).toEqual([])
    const blog = [nuevo('artifacts/blog/release-notes.md'), nuevo('artifacts/blog/index.html')]
    expect(notasDeProceso(blog, 'file', 'haz el blog', { files: ['artifacts/blog/release-notes.md'] })).toEqual([])
  })

  it('si el único resultado es el .md, es el entregable aunque se llame «notas»', () => {
    expect(notasDeProceso([nuevo('artifacts/notas-reunion.md')], 'file', 'pasa a limpio las notas')).toEqual([])
  })

  it('no toca lo que ya existía ni lo que está fuera de las carpetas de entregables', () => {
    expect(notasDeProceso([{ rel: 'artifacts/resumen.md', isNew: false }], 'text', 'hola')).toEqual([])
    expect(notasDeProceso([nuevo('docs/CHANGELOG.md'), nuevo('src/a.ts')], 'text', 'arregla el login')).toEqual([])
  })

  it('dentro de una web o una app entregada no toca nada', () => {
    const astro = [nuevo('artifacts/blog/src/content/posts/notas-de-viaje.md'), nuevo('artifacts/blog/package.json')]
    expect(notasDeProceso(astro, 'file', 'haz un blog con Astro')).toEqual([])
    const app = [nuevo('artifacts/app/TODO.md'), nuevo('artifacts/app/CHANGELOG.md'), nuevo('artifacts/app/index.js')]
    expect(notasDeProceso(app, 'file', 'haz una app de tareas')).toEqual([])
    const web = [nuevo('artifacts/web/release-notes.md'), nuevo('artifacts/web/index.html')]
    expect(notasDeProceso(web, 'file', 'web con notas de la versión')).toEqual([])
  })

  it('mira lo que ya hay en el disco: una página nueva de una web existente se queda', () => {
    const files = [{ rel: 'artifacts/site/index.md', isNew: false }, nuevo('artifacts/site/docs/release-notes.md')]
    const disk = ['artifacts/site/index.md', 'artifacts/site/docs/release-notes.md', 'artifacts/site/.vitepress/config.ts']
    expect(notasDeProceso(files, 'file', 'Añade las notas de la versión 2.0 a la web', {}, disk)).toEqual([])
    const readme = [{ rel: 'artifacts/app/config.js', isNew: false }, nuevo('artifacts/app/aws/README.md')]
    expect(notasDeProceso(readme, 'text', 'conecta la app con AWS', {}, ['artifacts/app/config.js', 'artifacts/app/aws/README.md'])).toEqual([])
  })

  it('no mueve nada dentro de una carpeta asignada por el plan', () => {
    expect(notasDeProceso([nuevo('artifacts/site/resumen.md')], 'text', 'mira', { files: ['artifacts/site/'] })).toEqual([])
    expect(notasDeProceso([nuevo('artifacts/resumen.md')], 'text', 'mira', { files: ['artifacts'] })).toEqual([])
  })

  it('si pidió un documento, aunque lo nombre distinto, se queda', () => {
    const files = [nuevo('artifacts/web/index.html'), nuevo('artifacts/summary.md')]
    expect(notasDeProceso(files, 'file', 'Haz la web y un documento con el resumen de los cambios')).toEqual([])
  })

  it('un nombre en otro idioma no deja sin proteger lo que se pidió', () => {
    expect(notasDeProceso([nuevo('artifacts/executive-summary.md'), nuevo('artifacts/deck.pptx')], 'file', 'Hazme un resumen ejecutivo y una presentación para el consejo')).toEqual([])
    expect(notasDeProceso([nuevo('artifacts/release-notes.md'), nuevo('artifacts/app/index.js')], 'file', 'saca la versión 2 de la app con sus notas de versión')).toEqual([])
    expect(notasDeProceso([nuevo('artifacts/meeting-notes.md')], 'text', 'redacta las notas de la reunión de ayer')).toEqual([])
    expect(notasDeProceso([nuevo('artifacts/book-summary.md')], 'text', 'resume este libro')).toEqual([])
  })

  it('pedir que se documente o unas notas con otras palabras también protege', () => {
    expect(notasDeProceso([nuevo('artifacts/vercel/README.md')], 'text', 'Configura el despliegue en Vercel y documenta los pasos')).toEqual([])
    expect(notasDeProceso([nuevo('artifacts/aws/README.md')], 'text', 'conecta con AWS y déjalo documentado')).toEqual([])
    expect(notasDeProceso([nuevo('artifacts/meeting-notes.md')], 'text', 'Prepárame unas notas de la reunión con esta transcripción')).toEqual([])
  })

  it('en inglés la revisión también va a notas, y un README suelto en artifacts/ se queda', () => {
    expect(notasDeProceso([nuevo('artifacts/pr-review/review-round-1.md')], 'text', 'Review PR #12 and fix what you find', { text: 'Review PR #12' })).toEqual(['artifacts/pr-review/review-round-1.md'])
    expect(notasDeProceso([nuevo('artifacts/README.md')], 'text', 'conecta el formulario con Formspree')).toEqual([])
  })

  it('un mensaje que pide una guía o una propuesta conserva su .md', () => {
    expect(notasDeProceso([nuevo('artifacts/guia-instalacion.md')], 'text', 'escribe una guía de instalación')).toEqual([])
    expect(notasDeProceso([nuevo('artifacts/propuesta.md')], 'text', 'redacta una propuesta comercial')).toEqual([])
    expect(notasDeProceso([nuevo('artifacts/propuesta.md')], 'text', 'redacta algo')).toEqual([])
    expect(notasDeProceso([nuevo('artifacts/r.md')], 'text', 'एक रिपोर्ट फ़ाइल बनाओ')).toEqual([])
  })

  it('en una tarea de texto no mueve lo que el plan le asignó', () => {
    expect(notasDeProceso([nuevo('artifacts/resumen.md')], 'text', 'mira esto', { files: ['artifacts/resumen.md'] })).toEqual([])
  })

  it('en carpetas del usuario mira .ai-cowork/entregables/', () => {
    expect(notasDeProceso([nuevo('.ai-cowork/entregables/review.md')], 'text', 'revisa el código')).toEqual(['.ai-cowork/entregables/review.md'])
  })

  it('las imágenes y el código nunca son notas', () => {
    expect(notasDeProceso([nuevo('artifacts/captura.png'), nuevo('artifacts/app.ts')], 'text', 'mira la web')).toEqual([])
  })
})

describe('rutaDeNota', () => {
  it('va a la carpeta oculta, por tarea, sin perder de dónde venía', () => {
    expect(rutaDeNota('artifacts/pr-review/review-round-1.md', '0123456789abcdef')).toBe(`${NOTES_DIR}/01234567/pr-review-review-round-1.md`)
    expect(rutaDeNota('.ai-cowork/entregables/a.md', 'abcdefgh-1')).toBe(`${NOTES_DIR}/abcdefgh/a.md`)
  })
})

describe('reglaSinArchivosDeProceso', () => {
  it('manda contar el trabajo en la respuesta y lo importante a la memoria', () => {
    const r = reglaSinArchivosDeProceso()
    expect(r).toContain('va en tu respuesta')
    expect(r).toContain('anotar_memoria')
    expect(r).not.toContain(NOTES_DIR)
  })
})

describe('cambiarRutas', () => {
  const moves = [{ from: 'artifacts/a.md', to: '.ai-cowork/notas/x/a.md' }]
  it('no toca una ruta más larga que empieza igual', () => {
    expect(cambiarRutas('ver artifacts/a.md.bak y artifacts/a.md.', moves)).toBe('ver artifacts/a.md.bak y .ai-cowork/notas/x/a.md.')
  })
  it('cambia también «./» y la ruta absoluta dentro del proyecto', () => {
    expect(cambiarRutas('mira ./artifacts/a.md', moves)).toBe('mira .ai-cowork/notas/x/a.md')
    expect(cambiarRutas('en /home/u/p/artifacts/a.md', moves, '/home/u/p')).toBe('en /home/u/p/.ai-cowork/notas/x/a.md')
    expect(cambiarRutas('en C:\\p\\artifacts\\a.md', moves, 'C:\\p')).toBe('en C:\\p/.ai-cowork/notas/x/a.md')
    expect(cambiarRutas('otro /otra/artifacts/a.md', moves, '/home/u/p')).toBe('otro /otra/artifacts/a.md')
  })
  it('entiende las barras de Windows', () => {
    expect(cambiarRutas('en artifacts\\a.md', moves)).toBe('en .ai-cowork/notas/x/a.md')
  })
})

describe('conNotas', () => {
  const line = (p: string) => `Notas: ${p}`
  it('cambia la ruta vieja por la nueva en la respuesta', () => {
    const moves = [{ from: 'artifacts/pr-review/review-round-1.md', to: '.ai-cowork/notas/01234567/pr-review-review-round-1.md' }]
    expect(conNotas('Dejé los fallos en artifacts/pr-review/review-round-1.md.', moves, line)).toBe('Dejé los fallos en .ai-cowork/notas/01234567/pr-review-review-round-1.md.')
  })
  it('si la respuesta no la nombra, añade una línea al final', () => {
    expect(conNotas('Hecho.', [{ from: 'artifacts/a.md', to: '.ai-cowork/notas/x/a.md' }], line)).toBe('Hecho.\n\nNotas: `.ai-cowork/notas/x/a.md`')
  })
  it('sin notas movidas, la respuesta no cambia', () => {
    expect(conNotas('Hecho.', [], line)).toBe('Hecho.')
  })
})
