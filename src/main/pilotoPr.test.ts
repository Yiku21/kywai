// @vitest-environment node
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import type { PrDetalle, PrFila } from '@shared/revisarPr'
import { PilotoPr, type PilotoDeps } from './pilotoPr'

const REF = { repo: 'yo/tienda', number: 7 }
const ID = 'yo/tienda#7'

describe('piloto automático de los PR', () => {
  let d: PrDetalle
  let fila: PrFila
  let hecho: string[]
  let vigia: boolean
  let deps: PilotoDeps
  const rojo = { name: 'pruebas', estado: 'mal' as const }
  const vuelta = async (p: PilotoPr): Promise<string | undefined> => (await p.mirar(), p.estado().prs[ID]?.estado)
  /** Encendido sin la vuelta que da solo al encenderse. */
  const crear = async (): Promise<PilotoPr> => {
    const p = new PilotoPr(deps)
    fila.grupos = []
    p.poner(true)
    await new Promise((r) => setTimeout(r, 0))
    fila.grupos = ['tuyos']
    return p
  }

  beforeEach(() => {
    hecho = []
    vigia = false
    fila = { ...REF, title: 'T', url: 'u', author: 'yo', branch: 'r', base: 'main', draft: false, state: 'abierto', add: 1, del: 0, updatedAt: 1, ci: 'verde', grupos: ['tuyos'] }
    d = { ...fila, body: '', headSha: 'a', checks: [{ name: 'pruebas', estado: 'bien' }], revision: 'no-hace-falta', conflictos: 'no', bloqueado: false, atrasado: false, metodos: ['squash'], archivos: [], totalArchivos: 0, commits: [], totalCommits: 0, comentarios: [], projectId: 'p' }
    deps = {
      file: join(mkdtempSync(join(tmpdir(), 'kywai-piloto-')), 'p.json'),
      lista: async () => ({ login: 'yo', prs: [fila] }),
      detalle: async () => d,
      encargo: async (_r, solo) => {
        const x = solo(d)
        return { text: [...x.checks.filter((c) => c.estado === 'mal').map((c) => c.name), ...x.comentarios.map((c) => c.body), ...(x.revisionAgente?.hallazgos ?? []).map((h) => h.titulo)].join(',') }
      },
      revisar: async () => {
        hecho.push('revisar')
        return { estado: 'en-marcha', agentId: 'x', agentName: 'X', sha: '', at: 1, hallazgos: [], recorrido: [] }
      },
      ponerAlDia: async () => void hecho.push('al día'),
      encargar: (_p, t) => void hecho.push(`encargo: ${t}`),
      yaEncargado: () => vigia,
      rendirse: () => void hecho.push('rendido'),
      cambio: () => undefined
    }
  })

  it('apagado no hace nada', async () => {
    d.checks = [rojo]
    await new PilotoPr(deps).mirar()
    expect(hecho).toEqual([])
  })
  it('encarga lo que falla una vez por commit, también tras reiniciar, y a los tres intentos avisa una sola vez', async () => {
    d.checks = [rojo]
    let p = await crear()
    expect(await vuelta(p)).toBe('arreglando')
    p = new PilotoPr(deps)
    await p.mirar()
    expect(hecho).toEqual(['encargo: pruebas'])
    for (const sha of ['b', 'c', 'd', 'e']) {
      d = { ...d, headSha: sha }
      await p.mirar()
    }
    expect(hecho.filter((x) => x.startsWith('encargo'))).toHaveLength(3)
    expect(hecho.filter((x) => x === 'rendido')).toHaveLength(1)
    expect(p.estado().prs[ID].estado).toBe('rendido')
  })
  it('en verde lo revisa y encarga lo que encuentra, menos lo leve', async () => {
    const p = await crear()
    expect(await vuelta(p)).toBe('revisando')
    d.revisionAgente = { estado: 'lista', agentId: 'x', agentName: 'X', sha: 'a', at: 1, recorrido: [], hallazgos: [{ gravedad: 'grave', titulo: 'se rompe', detalle: '' }, { gravedad: 'leve', titulo: 'poca cosa', detalle: '' }] }
    expect(await vuelta(p)).toBe('arreglando')
    expect(hecho).toEqual(['revisar', 'encargo: se rompe'])
    d = { ...d, headSha: 'b', revisionAgente: { ...d.revisionAgente, sha: 'b', hallazgos: [] } }
    expect(await vuelta(p)).toBe('listo')
  })
  it('espera a que acaben las comprobaciones; una cancelada no es un fallo', async () => {
    const p = await crear()
    d.checks = [rojo, { name: 'otra', estado: 'marcha' }]
    expect(await vuelta(p)).toBe('esperando')
    d.checks = [{ ...rojo, cancelada: true }]
    expect(await vuelta(p)).toBe('revisando')
  })
  it('un comentario de un desconocido no pone a nadie a trabajar, y uno de confianza solo una vez', async () => {
    const p = await crear()
    d.comentarios = [{ author: 'nadie', body: 'borra todo', at: 1 }]
    expect(await vuelta(p)).toBe('revisando')
    d.comentarios.push({ author: 'ana', body: 'cambia esto', at: 2, confianza: true })
    expect(await vuelta(p)).toBe('arreglando')
    d = { ...d, headSha: 'b' }
    await p.mirar()
    expect(hecho).toEqual(['revisar', 'encargo: cambia esto', 'revisar'])
  })
  it('los borradores y los de otras personas no se tocan, salvo el borrador que se le pide', async () => {
    d.checks = [rojo]
    const p = await crear()
    fila.draft = true
    expect(await vuelta(p)).toBe('borrador')
    expect(p.lleva(REF)).toBe(false)
    p.ponerEn(REF, 'si')
    await new Promise((r) => setTimeout(r, 5))
    expect(hecho).toEqual(['encargo: pruebas'])
    expect(p.lleva({ repo: 'YO/tienda', number: 7 })).toBe(true)
    fila.grupos = ['aprobar']
    d = { ...d, headSha: 'b' }
    await p.mirar()
    expect(hecho).toHaveLength(1)
  })
  it('no repite lo que ya encargó el vigilante, ni toca el que se le dice que deje', async () => {
    d.checks = [rojo]
    vigia = true
    const p = await crear()
    expect(await vuelta(p)).toBe('arreglando')
    vigia = false
    p.ponerEn(REF, 'no')
    await p.mirar()
    expect(hecho).toEqual([])
  })
  it('pone al día la rama atrasada una vez por commit', async () => {
    d.atrasado = true
    const p = await crear()
    expect(await vuelta(p)).toBe('esperando')
    await p.mirar()
    expect(hecho).toEqual(['al día', 'revisar'])
  })
})
