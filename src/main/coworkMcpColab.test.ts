// Herramientas MCP de pizarras (D22): el agente lista, lee y escribe en las pizarras con el token
// que le saca el portal (los agentes no se invitan: entran solos, con el permiso de su usuario). El portal y colab-server son simulados con un fetch que responde como los reales.
import { beforeEach, describe, expect, it, vi } from 'vitest'

const PID = 'abc123xyz456'
const AGENT = 'agente-hermes-1'

const fixture = vi.hoisted(() => ({
  calls: [] as Array<{ method: string; url: string; body?: unknown }>,
  permisos: {} as Record<string, string>,
  items: [] as Array<Record<string, unknown>>,
  marcos: [] as Array<Record<string, unknown>>,
  reset(): void {
    this.calls = []
    this.permisos = {}
    this.items = []
    this.marcos = []
  }
}))

vi.stubGlobal(
  'fetch',
  (input: string | URL, init?: RequestInit) => {
    const url = String(input)
    const method = String(init?.method ?? 'GET')
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined
    fixture.calls.push({ method, url, body })
    const resp = (data: unknown, status = 200) => ({ status, ok: status >= 200 && status < 300, json: async () => data })
    // Portal (la capa social).
    if (url.startsWith('https://cuenta.example.test/api/pizarras')) {
      if (method === 'GET' && url.includes('/acceso?como=')) {
        const pid = url.split('/api/pizarras/')[1].split('/')[0]
        const como = decodeURIComponent(url.split('como=')[1])
        // El portal da el acceso a los agentes de quien llama en las pizarras donde ese usuario está.
        if (pid === PID) {
          return resp({ ok: true, acceso: { id: pid, colab: 'http://colab.example.test', acceso: 'tok-' + como, permiso: fixture.permisos[pid] ?? 'colaborar' } })
        }
        return resp({ ok: false, aviso: 'Esa persona no está en la pizarra.' }, 404)
      }
      if (method === 'GET' && url === 'https://cuenta.example.test/api/pizarras') {
        return resp({
          pizarras: [
            { id: PID, nombre: 'Plan del curso', plantilla: '', creado: 1, soy: 'dueno', permiso: 'colaborar', estado: 'dentro', dueno: { codigo: 'ABCD-EFGH', clave: 'ABCDEFGH', nombre: 'Yo' }, miembros: [] }
          ],
          invitaciones: 0,
          topes: { pizarras: 3, amigos: 3, usados: 1 },
          colab: 'http://colab.example.test',
          yo: 'yo-1'
        })
      }
      return resp({}, 404)
    }
    // colab-server (la capa en vivo).
    if (url.startsWith('http://colab.example.test/api/')) {
      const auth = (init?.headers ?? {}) as Record<string, string>
      if (auth.Authorization !== 'Bearer tok-' + AGENT) return resp({ error: 'token no válido' }, 401)
      const ruta = url.replace('http://colab.example.test/api', '')
      // Con permiso «ver» el servidor no deja escribir (como el real).
      if (fixture.permisos[PID] === 'ver' && method !== 'GET') return resp({ error: 'no tienes permiso para escribir' }, 403)
      if (method === 'GET' && ruta === `/pizarras/${PID}`) {
        return resp({
          board: { id: PID, name: 'Plan del curso', members: {} },
          items: fixture.items,
          frames: fixture.marcos,
          comments: fixture.items.length ? [{ id: 'cmt1', item_id: fixture.items[0]?.id ?? '', author: 'yo-1', text: '¿Puedes ampliar esto?', created_at: 1, resolved: false, replies: [] }] : [],
          votes: []
        })
      }
      if (method === 'GET' && ruta === `/pizarras/${PID}/objetos`) return resp({ objetos: fixture.items, marcos: [] })
      if (method === 'POST' && ruta === `/pizarras/${PID}/objetos`) {
        const o = (body?.objeto ?? {}) as Record<string, unknown>
        const nuevo = { id: 'obj-' + (fixture.items.length + 1), kind: o.kind, x: o.x ?? 0, y: o.y ?? 0, w: o.w ?? 0, h: o.h ?? 0, rotation: 0, z: 0, locked: false, data: o.data ?? {}, created_by: AGENT, created_at: 1, updated_at: 1 }
        fixture.items.push(nuevo)
        return resp({ objeto: nuevo })
      }
      const upd = /^\/pizarras\/[a-z0-9]+\/objetos\/([^/]+)$/.exec(ruta)
      if (upd) {
        const item = fixture.items.find((i) => i.id === decodeURIComponent(upd[1]))
        if (!item) return resp({ error: 'objeto no encontrado' }, 404)
        if (method === 'PUT') {
          const patch = (body?.patch ?? {}) as Record<string, unknown>
          if (patch.data) item.data = patch.data
          for (const k of ['x', 'y', 'w', 'h']) if (typeof patch[k] === 'number') item[k] = patch[k]
          if (typeof patch.locked === 'boolean') item.locked = patch.locked
          return resp({ objeto: item })
        }
        if (method === 'DELETE') {
          fixture.items = fixture.items.filter((i) => i.id !== item.id)
          return resp({ ok: true })
        }
      }
      if (method === 'POST' && ruta === `/pizarras/${PID}/comentarios`) {
        return resp({ comentario: { id: 'cmt-nuevo', item_id: body?.objeto ?? null, author: AGENT, text: String(body?.texto ?? ''), created_at: 1, resolved: false, replies: [] } })
      }
      if (method === 'POST' && ruta === `/pizarras/${PID}/marcos`) {
        const m = { id: 'mar-' + (fixture.marcos.length + 1), name: body?.nombre, x: body?.x, y: body?.y, w: body?.w, h: body?.h, order: fixture.marcos.length + 1 }
        fixture.marcos.push(m)
        return resp({ marco: m })
      }
      const marco = /^\/pizarras\/[a-z0-9]+\/marcos\/([^/]+)$/.exec(ruta)
      if (marco) {
        const m = fixture.marcos.find((x) => x.id === decodeURIComponent(marco[1]))
        if (!m) return resp({ error: 'marco no encontrado' }, 404)
        if (method === 'PUT') {
          if (body?.nombre) m.name = body.nombre
          for (const k of ['x', 'y', 'w', 'h']) if (typeof body?.[k] === 'number') m[k] = body[k]
          if (typeof body?.orden === 'number') m.order = body.orden
          return resp({ marco: m })
        }
        if (method === 'DELETE') {
          fixture.marcos = fixture.marcos.filter((x) => x.id !== m.id)
          return resp({ ok: true })
        }
      }
      if (/\/comentarios\/[^/]+\/(respuesta|resuelto)$/.test(ruta) && method === 'POST') return resp({ ok: true })
      if (/\/comentarios\/[^/]+$/.test(ruta) && method === 'DELETE') return resp({ ok: true })
      if (method === 'POST' && ruta === `/pizarras/${PID}/reacciones`) return resp({ ok: true })
      return resp({ error: 'ruta no simulada: ' + ruta }, 404)
    }
    return resp({ error: 'url no simulada: ' + url }, 404)
  }
)

import { COLAB_LOCAL_TOOLS, COLAB_TOOLS, callTool, colabLocalTools, toolsFor } from './coworkMcp'

const ctx = { projectId: 'p1', runId: 'r1', taskId: 't1', taskTitle: 'Tarea', agentId: AGENT, agentName: 'Hermes' }

beforeEach(() => {
  fixture.reset()
  vi.stubEnv('KYWAI_VOZ_URL', 'https://cuenta.example.test/api/voz')
  vi.stubEnv('KYWAI_VOZ_SECRETO', 'secreto-de-prueba')
})

describe('pizarras: herramientas colab_* para los agentes (D22)', () => {
  it('las llevan las tareas, junto a la pizarra del equipo', () => {
    const names = toolsFor(ctx).map((t) => t.name)
    for (const n of COLAB_TOOLS.map((t) => t.name)) expect(names).toContain(n)
  })

  it('colab_pizarras lista las pizarras del dueño con su ID', async () => {
    const r = await callTool(ctx, 'colab_pizarras', {})
    expect(r).toContain('Plan del curso')
    expect(r).toContain(PID)
    expect(r).toContain('1/3')
  })

  it('el agente lee la pizarra sin que nadie lo invite: pide su acceso y listo', async () => {
    fixture.items.push({ id: 'n1', kind: 'stickyNote', x: 10, y: 20, w: 220, h: 220, data: { texto: 'Reunión el lunes', color: '#fff3bf' }, created_by: 'yo-1', created_at: 1, updated_at: 1 })
    const r = (await callTool(ctx, 'colab_pizarra_leer', { pizarra: PID })) as string
    expect(r).toContain('Plan del curso')
    expect(r).toContain('Reunión del lunes'.slice(0, 6))
    expect(r).toContain('[n1]')
    // Un solo acceso y ninguna invitación: los agentes no se invitan.
    expect(fixture.calls.filter((c) => c.url.includes('/acceso?como=')).length).toBe(1)
    expect(fixture.calls.some((c) => c.url.includes('invitar'))).toBe(false)
  })

  it('con más de 80 objetos: se leen por partes con «desde» y uno concreto entero con «objetos»', async () => {
    for (let i = 0; i < 209; i++) fixture.items.push({ id: `o${i}`, kind: 'stickyNote', x: i, y: 0, w: 240, h: 160, data: { texto: `Nota ${i}` }, created_by: 'yo-1', created_at: 1, updated_at: 1 })
    fixture.items.push({ id: 'doc', kind: 'text', x: 0, y: 0, w: 600, h: 800, data: { documento: true, texto: '# Regla\n' + 'x'.repeat(400) + ' FIN' }, created_by: 'yo-1', created_at: 1, updated_at: 1 })
    const a = (await callTool(ctx, 'colab_pizarra_leer', { pizarra: PID })) as string
    expect(a).toContain('[o0]')
    expect(a).not.toContain('[o80]')
    expect(a).toContain('«desde»: 80')
    const b = (await callTool(ctx, 'colab_pizarra_leer', { pizarra: PID, desde: 200 })) as string
    expect(b).toContain('[o208]')
    expect(b).toContain('[doc]')
    expect(b).not.toContain('- [o0]')
    const c = (await callTool(ctx, 'colab_pizarra_leer', { pizarra: PID, objetos: ['doc', 'nada'] })) as string
    expect(c).toContain(' FIN')
    expect(c).toContain('[nada] no está')
    expect(c).not.toContain('- [o1]')
  })

  it('una pizarra en la que su usuario no está no se abre', async () => {
    await expect(callTool(ctx, 'colab_pizarra_leer', { pizarra: 'zzz999yyy888' })).rejects.toThrow('No tienes acceso')
  })

  it('colab_objeto_crear escribe en el lienzo con su propio uid', async () => {
    const r = (await callTool(ctx, 'colab_objeto_crear', { pizarra: PID, tipo: 'stickyNote', texto: 'Resumen: falta el logo', x: 300, y: 40 })) as string
    expect(r).toContain('obj-1')
    const llamada = fixture.calls.find((c) => c.url.endsWith('/objetos') && c.method === 'POST')
    expect(llamada?.body).toMatchObject({ objeto: { kind: 'stickyNote', x: 300, y: 40, data: { texto: 'Resumen: falta el logo', color: '#fff3bf' } } })
    expect(fixture.items[0].created_by).toBe(AGENT)
  })

  it('colab_objeto_cambiar fusiona el texto sin pisar el color actual', async () => {
    fixture.items.push({ id: 'n2', kind: 'stickyNote', x: 10, y: 10, w: 220, h: 220, data: { texto: 'antes', color: '#d3f9d8' }, created_by: 'yo-1', created_at: 1, updated_at: 1 })
    await callTool(ctx, 'colab_objeto_cambiar', { pizarra: PID, objeto: 'n2', texto: 'después', x: 50 })
    expect(fixture.items[0].data).toEqual({ texto: 'después', color: '#d3f9d8' })
    expect(fixture.items[0].x).toBe(50)
  })

  it('colab_objeto_borrar lo saca del lienzo', async () => {
    fixture.items.push({ id: 'n3', kind: 'text', x: 10, y: 10, w: 100, h: 40, data: { texto: 'adiós' }, created_by: AGENT, created_at: 1, updated_at: 1 })
    const r = (await callTool(ctx, 'colab_objeto_borrar', { pizarra: PID, objeto: 'n3' })) as string
    expect(r).toContain('Borrado')
    expect(fixture.items).toEqual([])
  })

  it('con permiso «solo ver» no puede escribir y se lo dice claro', async () => {
    fixture.permisos[PID] = 'ver'
    await expect(callTool(ctx, 'colab_objeto_crear', { pizarra: PID, tipo: 'text', texto: 'hola' })).rejects.toThrow('solo ver')
    expect(fixture.items).toEqual([])
  })

  it('colab_comentario_crear deja el comentario en la pizarra', async () => {
    const r = (await callTool(ctx, 'colab_comentario_crear', { pizarra: PID, texto: '¿Usamos el azul o el verde?', objeto: 'n1' })) as string
    expect(r).toContain('Comentario')
    const llamada = fixture.calls.find((c) => c.url.endsWith('/comentarios') && c.method === 'POST')
    expect(llamada?.body).toMatchObject({ objeto: 'n1', texto: '¿Usamos el azul o el verde?' })
  })
})

describe('pizarras: control total para los agentes del usuario (D22)', () => {
  it('colab_objetos_crear pone un diagrama entero de una vez y devuelve los IDs en orden', async () => {
    const r = (await callTool(ctx, 'colab_objetos_crear', {
      pizarra: PID,
      objetos: [
        { tipo: 'rectangle', texto: 'Ingresos', x: 100, y: 100, w: 200, h: 100, color: '#08ba7d', tamano: 20, negrita: true },
        { tipo: 'rectangle', texto: 'Gastos', x: 400, y: 100, w: 200, h: 100, color: '#fe7c13' },
        { tipo: 'arrow', x: 310, y: 150, w: 80, h: 0 }
      ]
    })) as string
    expect(r).toContain('Creados 3 objetos')
    expect(r).toContain('1=[obj-1]')
    expect(fixture.items.map((i) => i.kind)).toEqual(['rectangle', 'rectangle', 'arrow'])
    expect((fixture.items[0].data as Record<string, unknown>)).toMatchObject({ texto: 'Ingresos', color: '#08ba7d', tamano: 20, negrita: true })
  })

  it('un lote con un tipo malo dice cuál es el objeto que falla y no crea nada', async () => {
    await expect(callTool(ctx, 'colab_objetos_crear', { pizarra: PID, objetos: [{ tipo: 'stickyNote', texto: 'ok' }, { tipo: 'cosa' }] })).rejects.toThrow('Objeto 2')
    expect(fixture.items).toEqual([])
  })

  it('los marcos se crean, se leen en orden, se cambian y se borran', async () => {
    const c = (await callTool(ctx, 'colab_marco_crear', { pizarra: PID, nombre: 'Por hacer', x: 0, y: 0, w: 300, h: 500 })) as string
    expect(c).toContain('[mar-1]')
    await callTool(ctx, 'colab_marco_crear', { pizarra: PID, nombre: 'Hecho', x: 400, y: 0 })
    const leer = (await callTool(ctx, 'colab_pizarra_leer', { pizarra: PID })) as string
    expect(leer).toContain('Marcos (por orden de presentación)')
    expect(leer).toContain('[mar-1] «Por hacer» en (0, 0) de 300×500')
    await callTool(ctx, 'colab_marco_cambiar', { pizarra: PID, marco: 'mar-2', nombre: 'Terminado', orden: 1 })
    expect(fixture.marcos[1]).toMatchObject({ name: 'Terminado', order: 1 })
    await callTool(ctx, 'colab_marco_borrar', { pizarra: PID, marco: 'mar-1' })
    expect(fixture.marcos.map((m) => m.id)).toEqual(['mar-2'])
    await expect(callTool(ctx, 'colab_marco_cambiar', { pizarra: PID, marco: 'mar-2' })).rejects.toThrow('Indica qué cambiar')
  })

  it('colab_tablero_crear deja marcos con título y fichas blancas legibles, a la derecha de lo que ya hay', async () => {
    fixture.items.push({ id: 'viejo', kind: 'stickyNote', x: 0, y: 40, w: 220, h: 220, data: { texto: 'a' }, created_by: 'yo-1', created_at: 1, updated_at: 1 })
    const r = (await callTool(ctx, 'colab_tablero_crear', {
      pizarra: PID,
      formato: 'tarjetas',
      secciones: [
        { titulo: 'Esperando', tarjetas: [{ titulo: 'PR 560', texto: 'Espera el verde' }, 'Otra más'] },
        { titulo: 'Hecho', tarjetas: ['Algo hecho'] }
      ]
    })) as string
    expect(r).toContain('Tablero creado')
    expect(r).toContain('2 marco(s)')
    expect(r).toContain('3 ficha(s)')
    expect(fixture.marcos.map((m) => m.name)).toEqual(['Esperando', 'Hecho'])
    // A la derecha de lo que ya había (220 de ancho) con un hueco, a su altura.
    expect(fixture.marcos[0]).toMatchObject({ x: 380, y: 40 })
    const tarjetas = fixture.items.filter((i) => i.id !== 'viejo')
    expect(tarjetas).toHaveLength(3)
    expect(tarjetas[0].kind).toBe('text')
    expect(tarjetas[0].data).toMatchObject({ texto: ['## PR 560', 'Espera el verde'].join(String.fromCharCode(10)), documento: true, tamano: 16 })
    // Cada tarjeta cae dentro de un marco.
    for (const c of tarjetas) expect(fixture.marcos.some((m) => Number(c.x) >= Number(m.x) && Number(c.x) + Number(c.w) <= Number(m.x) + Number(m.w))).toBe(true)
  })

  it('colab_tablero_crear (por defecto) hace UN marco por tema con tarjetas grandes y no lo parte aunque tenga muchas', async () => {
    const r = (await callTool(ctx, 'colab_tablero_crear', {
      pizarra: PID,
      x: 0,
      y: 0,
      secciones: [{ titulo: 'Hecho', tarjetas: Array.from({ length: 67 }, (_, i) => 'Cosa hecha ' + i) }]
    })) as string
    expect(r).toContain('1 marco(s)')
    expect(fixture.marcos.map((m) => m.name)).toEqual(['Hecho'])
    expect(fixture.items).toHaveLength(67)
    expect(new Set(fixture.items.map((i) => i.w))).toEqual(new Set([520]))
    expect(Number(fixture.marcos[0].w)).toBeGreaterThan(2000) // 4 columnas, no una tira estrecha
  })

  it('colab_tablero_crear con «reemplaza» borra las notas de antes DESPUÉS de crear las fichas', async () => {
    fixture.items.push({ id: 'vieja1', kind: 'stickyNote', x: 0, y: 0, w: 220, h: 220, data: { texto: 'Hecho uno' }, created_by: 'yo-1', created_at: 1, updated_at: 1 })
    fixture.items.push({ id: 'vieja2', kind: 'stickyNote', x: 300, y: 0, w: 220, h: 220, data: { texto: 'Se queda' }, created_by: 'yo-1', created_at: 1, updated_at: 1 })
    const r = (await callTool(ctx, 'colab_tablero_crear', {
      pizarra: PID,
      x: 1000,
      y: 0,
      secciones: [{ titulo: 'Hecho', tarjetas: [{ titulo: 'Hecho uno', meta: '2 dic · Noa · hecho', campos: [{ nombre: 'Estado', valor: 'Hecho' }] }] }],
      reemplaza: ['vieja1', 'no-existe']
    })) as string
    expect(r).toContain('Borradas 1')
    expect(fixture.items.map((i) => i.id)).toContain('vieja2')
    expect(fixture.items.map((i) => i.id)).not.toContain('vieja1')
    expect(fixture.items.find((i) => i.kind === 'text')?.data).toMatchObject({ texto: '## Hecho uno\n_2 dic · Noa · hecho_\n**Estado:** Hecho', documento: true })
  })

  it('colab_tarjeta_crear añade una ficha al marco con el formato de las demás y hace crecer el marco', async () => {
    await callTool(ctx, 'colab_tablero_crear', { pizarra: PID, x: 0, y: 0, secciones: [{ titulo: 'Hecho', tarjetas: [{ titulo: 'Una', texto: 'a' }, { titulo: 'Dos', texto: 'b' }] }] })
    const antes = fixture.items.length
    const hMarco = Number(fixture.marcos[0].h)
    const r = (await callTool(ctx, 'colab_tarjeta_crear', { pizarra: PID, marco: 'mar-1', titulo: 'Tres', meta: 'hoy', texto: 'c', campos: [{ nombre: 'Qué', valor: 'algo' }] })) as string
    expect(r).toContain('añadida al marco [mar-1]')
    expect(fixture.items).toHaveLength(antes + 1)
    const nueva = fixture.items[fixture.items.length - 1]
    expect(nueva.kind).toBe('text')
    expect(nueva.data).toMatchObject({ texto: '## Tres\n_hoy_\nc\n**Qué:** algo', documento: true, tamano: 16 })
    expect(nueva.w).toBe(fixture.items[0].w)
    expect(Number(nueva.h)).toBeGreaterThanOrEqual(Number(fixture.items[0].h)) // del mismo alto, o más si lleva más datos (nunca se corta el texto)
    expect(Number(fixture.marcos[0].h)).toBeGreaterThan(hMarco)
    expect(Number(nueva.y) + Number(nueva.h)).toBeLessThanOrEqual(Number(fixture.marcos[0].y) + Number(fixture.marcos[0].h))
    await expect(callTool(ctx, 'colab_tarjeta_crear', { pizarra: PID, marco: 'nada', titulo: 'x' })).rejects.toThrow('No hay ningún marco')
    await expect(callTool(ctx, 'colab_tarjeta_crear', { pizarra: PID, marco: 'mar-1' })).rejects.toThrow('Falta el contenido')
  })

  it('ORDENAR un tablero que ya tiene un marco «Hecho» (con una lista estrecha y notas): lo sustituye en su sitio, sin duplicar ni poner nada encima', async () => {
    // Como el tablero de Noa: un marco «Hecho» estrecho con una lista de filas y dos notas sueltas dentro, y otro marco al lado.
    fixture.marcos.push({ id: 'viejo-hecho', name: 'Hecho', x: 1000, y: 200, w: 340, h: 900, order: 1 })
    fixture.marcos.push({ id: 'otro', name: 'Ideas', x: 100, y: 200, w: 600, h: 400, order: 2 })
    fixture.items.push({ id: 'lista', kind: 'list', x: 1010, y: 220, w: 320, h: 300, data: { filas: ['Panel derecho — v1.127.3 · 30 nov', 'Web como API — v1.121.0 · 30 nov'] }, created_by: 'yo-1', created_at: 1, updated_at: 1 })
    fixture.items.push({ id: 'nota1', kind: 'stickyNote', x: 1010, y: 600, w: 300, h: 150, data: { texto: 'Orden /acelerar\nv1.114.0 · 30 nov' }, created_by: 'yo-1', created_at: 1, updated_at: 1 })
    fixture.items.push({ id: 'idea', kind: 'stickyNote', x: 150, y: 260, w: 200, h: 200, data: { texto: 'Una idea' }, created_by: 'yo-1', created_at: 1, updated_at: 1 })
    const r = (await callTool(ctx, 'colab_tablero_crear', {
      pizarra: PID,
      secciones: [{ titulo: 'Hecho', tarjetas: [{ titulo: 'Panel derecho', meta: '30 nov · Claude · cambio', texto: 'Una cosa a la vez.' }] }]
    })) as string
    expect(r).toContain('Sustituye a 1 marco')
    // El marco viejo y lo de dentro ya no están; el otro marco y su nota siguen.
    expect(fixture.marcos.map((m) => m.id)).not.toContain('viejo-hecho')
    expect(fixture.marcos.map((m) => m.id)).toContain('otro')
    expect(fixture.items.map((i) => i.id)).toEqual(expect.arrayContaining(['idea']))
    for (const id of ['lista', 'nota1']) expect(fixture.items.map((i) => i.id)).not.toContain(id)
    // Un solo marco «Hecho», donde estaba el viejo, con fichas: la nueva y las que solo estaban en la lista o en la nota (sin repetir «Panel derecho»).
    const hecho = fixture.marcos.filter((m) => m.name === 'Hecho')
    expect(hecho).toHaveLength(1)
    expect(hecho[0]).toMatchObject({ x: 1000, y: 200 })
    const fichas = fixture.items.filter((i) => i.kind === 'text')
    expect(fichas.map((f) => String((f.data as Record<string, unknown>).texto).split('\n')[0])).toEqual(['## Panel derecho', '## Web como API', '## Orden /acelerar'])
    expect(fichas.every((f) => (f.data as Record<string, unknown>).documento === true)).toBe(true)
    // Nada encima de lo que se queda.
    const idea = fixture.items.find((i) => i.id === 'idea')!
    for (const f of fichas) expect(Number(f.x) >= Number(idea.x) + Number(idea.w) || Number(f.x) + Number(f.w) <= Number(idea.x)).toBe(true)
  })

  it('si el sitio que pide el agente pisa algo que se queda, el tablero va a la derecha de todo', async () => {
    fixture.items.push({ id: 'n', kind: 'stickyNote', x: 0, y: 0, w: 400, h: 400, data: { texto: 'Algo' }, created_by: 'yo-1', created_at: 1, updated_at: 1 })
    await callTool(ctx, 'colab_tablero_crear', { pizarra: PID, x: 10, y: 10, secciones: [{ titulo: 'Nuevo', tarjetas: ['uno'] }] })
    expect(Number(fixture.marcos[0].x)).toBeGreaterThanOrEqual(400 + 160)
  })

  it('una nota o lista suelta dentro de un marco se rechaza y apunta a colab_tarjeta_crear', async () => {
    fixture.marcos.push({ id: 'm1', name: 'Hecho', x: 0, y: 0, w: 1000, h: 800, order: 1 })
    await expect(callTool(ctx, 'colab_objeto_crear', { pizarra: PID, tipo: 'stickyNote', texto: 'Algo hecho', x: 100, y: 100 })).rejects.toThrow('colab_tarjeta_crear')
    await expect(callTool(ctx, 'colab_objetos_crear', { pizarra: PID, objetos: [{ tipo: 'list', texto: 'a\nb', x: 50, y: 50 }] })).rejects.toThrow('No se creó nada')
    expect(fixture.items).toHaveLength(0)
    // Fuera del marco sí se puede.
    await callTool(ctx, 'colab_objeto_crear', { pizarra: PID, tipo: 'stickyNote', texto: 'Fuera', x: 1500, y: 100 })
    expect(fixture.items).toHaveLength(1)
  })

  it('cuatro o más notas sueltas de golpe se rechazan: van en fichas con colab_tablero_crear', async () => {
    const notas = Array.from({ length: 4 }, (_, i) => ({ tipo: 'stickyNote', texto: 'Nota ' + i, x: i * 300, y: 0 }))
    await expect(callTool(ctx, 'colab_objetos_crear', { pizarra: PID, objetos: notas })).rejects.toThrow('colab_tablero_crear')
    expect(fixture.items).toHaveLength(0)
  })

  it('colab_tablero_crear con x e y no lee la pizarra, y sin secciones lo dice', async () => {
    await callTool(ctx, 'colab_tablero_crear', { pizarra: PID, x: 10, y: 20, secciones: [{ titulo: 'A', tarjetas: ['uno'] }] })
    expect(fixture.marcos[0]).toMatchObject({ x: 10, y: 20 })
    await expect(callTool(ctx, 'colab_tablero_crear', { pizarra: PID, secciones: [] })).rejects.toThrow('Falta «secciones»')
  })

  it('colab_documento_crear deja TODO el texto junto en un solo objeto «documento», a la derecha de lo que ya hay y del alto justo', async () => {
    fixture.items.push({ id: 'viejo', kind: 'stickyNote', x: 0, y: 40, w: 220, h: 220, data: { texto: 'a' }, created_by: 'yo-1', created_at: 1, updated_at: 1 })
    const r = (await callTool(ctx, 'colab_documento_crear', { pizarra: PID, titulo: 'Plan de lanzamiento', contenido: '## Objetivo\nSacar la 1.0 el viernes.\n- Probar el pago\n- **Avisar** a los amigos\n1. Revisar' })) as string
    expect(r).toContain('Documento [')
    const docs = fixture.items.filter((i) => i.id !== 'viejo')
    expect(docs).toHaveLength(1) // un solo objeto, no tarjetas
    expect(docs[0]).toMatchObject({ kind: 'text', x: 380, y: 40, w: 840 })
    expect(Number(docs[0].h)).toBeGreaterThan(120)
    const d = docs[0].data as Record<string, unknown>
    expect(d.documento).toBe(true)
    expect(String(d.texto).startsWith('# Plan de lanzamiento\n\n## Objetivo')).toBe(true)
    expect(fixture.marcos).toHaveLength(0)
  })

  it('colab_documento_crear respeta x e y (sin leer la pizarra), limita el ancho y pide contenido', async () => {
    await callTool(ctx, 'colab_documento_crear', { pizarra: PID, x: 5, y: 6, w: 99999, contenido: 'Hola' })
    expect(fixture.items[0]).toMatchObject({ x: 5, y: 6, w: 1200 })
    expect(fixture.calls.some((c) => c.method === 'GET' && c.url.endsWith(`/pizarras/${PID}`))).toBe(false)
    await expect(callTool(ctx, 'colab_documento_crear', { pizarra: PID, contenido: '   ' })).rejects.toThrow('Falta «contenido»')
  })

  it('no deja poner un círculo ENCIMA de un texto (ni nuevo contra nuevo ni contra lo que ya hay) y explica cómo ponerlo al lado', async () => {
    // Como en la captura de Noa: el título de 190×75 y un óvalo de 40×26 encima de su esquina.
    await expect(
      callTool(ctx, 'colab_objetos_crear', {
        pizarra: PID,
        objetos: [
          { tipo: 'text', texto: 'Esperando el sí de Noa', x: 100, y: 100, w: 190, h: 75 },
          { tipo: 'ellipse', x: 110, y: 110, w: 40, h: 26 }
        ]
      })
    ).rejects.toThrow('ENCIMA del texto')
    expect(fixture.items).toHaveLength(0)
    fixture.items.push({ id: 'titulo', kind: 'text', x: 0, y: 0, w: 200, h: 60, data: { texto: 'Título' }, created_by: 'yo-1', created_at: 1, updated_at: 1 })
    await expect(callTool(ctx, 'colab_objeto_crear', { pizarra: PID, tipo: 'ellipse', x: 10, y: 10, w: 30, h: 30 })).rejects.toThrow('AL LADO')
    // Al lado (con hueco) sí, y una forma grande de fondo también.
    await callTool(ctx, 'colab_objeto_crear', { pizarra: PID, tipo: 'ellipse', x: -50, y: 15, w: 30, h: 30 })
    await callTool(ctx, 'colab_objeto_crear', { pizarra: PID, tipo: 'rectangle', x: -20, y: -20, w: 600, h: 400 })
    expect(fixture.items).toHaveLength(3)
  })

  it('colab_documentos_crear ordena por temas en documentos del mismo ancho y borra solo las originales que de verdad hay', async () => {
    fixture.items.push(
      { id: 'n1', kind: 'stickyNote', x: 0, y: 0, w: 120, h: 60, data: { texto: 'a' }, created_by: 'yo-1', created_at: 1, updated_at: 1 },
      { id: 'n2', kind: 'stickyNote', x: 0, y: 80, w: 120, h: 60, data: { texto: 'b' }, created_by: 'yo-1', created_at: 1, updated_at: 1 }
    )
    const r = (await callTool(ctx, 'colab_documentos_crear', {
      pizarra: PID,
      x: 500,
      y: 0,
      documentos: [
        { titulo: 'Esperando', contenido: '- a\n- b' },
        { titulo: 'Hecho', contenido: '- c' }
      ],
      reemplaza: ['n1', 'n2', 'no-existe']
    })) as string
    expect(r).toContain('Creados 2 documento(s)')
    expect(r).toContain('Borradas 2')
    const docs = fixture.items.filter((i) => (i.data as Record<string, unknown>)?.documento === true)
    expect(docs).toHaveLength(2)
    expect(new Set(docs.map((d) => d.w)).size).toBe(1)
    expect(fixture.items.some((i) => i.id === 'n1' || i.id === 'n2')).toBe(false)
    await expect(callTool(ctx, 'colab_documentos_crear', { pizarra: PID, documentos: [] })).rejects.toThrow('Falta «documentos»')
  })

  it('colab_documentos_crear en modo fichas pone un marco de fondo con el nombre y fichas del mismo tamaño dentro', async () => {
    const r = (await callTool(ctx, 'colab_documentos_crear', {
      pizarra: PID,
      x: 100,
      y: 100,
      modo: 'fichas',
      marco: 'Registro del equipo',
      documentos: [
        { titulo: 'Uno', contenido: '_29 nov · Codex · decisión_\nTexto corto.\n**Dónde:** a.md' },
        { titulo: 'Dos', contenido: '_29 nov · Codex · cambio_\n' + 'Texto bastante más largo. '.repeat(20) + '\n**Dónde:** b.md' }
      ]
    })) as string
    expect(r).toContain('Creados 2 ficha(s) del mismo tamaño')
    expect(fixture.marcos).toHaveLength(1)
    const fichas = fixture.items.filter((i) => (i.data as Record<string, unknown>)?.documento === true)
    expect(fichas).toHaveLength(2)
    expect(new Set(fichas.map((d) => d.h)).size).toBe(1)
    const m = fixture.marcos[0] as unknown as Record<string, number | string>
    expect(m.name).toBe('Registro del equipo')
    for (const f of fichas) {
      const [fx, fy, fw, fh] = [Number(f.x), Number(f.y), Number(f.w), Number(f.h)]
      expect((fx - Number(m.x) - 30) % 600).toBe(0) // columnas cada 540 + 60 de hueco
      expect(fy).toBe(Number(m.y) + 60)
      expect(fx + fw).toBeLessThanOrEqual(Number(m.x) + Number(m.w) - 30)
      expect(fy + fh).toBeLessThanOrEqual(Number(m.y) + Number(m.h) - 30)
      expect(fw).toBe(540)
      expect(fh).toBeGreaterThanOrEqual(390)
    }
  })

  it('responde, resuelve y borra comentarios, y reacciona a un objeto', async () => {
    expect(await callTool(ctx, 'colab_comentario_responder', { pizarra: PID, comentario: 'cmt1', texto: 'Hecho: ampliado' })).toContain('Respuesta añadida')
    expect(await callTool(ctx, 'colab_comentario_resolver', { pizarra: PID, comentario: 'cmt1' })).toContain('resuelto')
    expect(await callTool(ctx, 'colab_comentario_resolver', { pizarra: PID, comentario: 'cmt1', resuelto: false })).toContain('reabierto')
    expect(await callTool(ctx, 'colab_comentario_borrar', { pizarra: PID, comentario: 'cmt1' })).toContain('borrado')
    expect(await callTool(ctx, 'colab_reaccion', { pizarra: PID, objeto: 'n1', emoji: '✅' })).toContain('✅')
    const llamada = fixture.calls.find((c) => c.url.endsWith('/resuelto') && (c.body as Record<string, unknown>)?.resuelto === false)
    expect(llamada).toBeDefined()
  })

  it('cambiar un objeto admite formato de texto', async () => {
    fixture.items.push({ id: 'n9', kind: 'stickyNote', x: 0, y: 0, w: 220, h: 220, data: { texto: 'a', color: '#fff3bf' }, created_by: 'yo-1', created_at: 1, updated_at: 1 })
    await callTool(ctx, 'colab_objeto_cambiar', { pizarra: PID, objeto: 'n9', tamano: 32, negrita: true, alinear: 'center' })
    expect(fixture.items[0].data).toMatchObject({ texto: 'a', tamano: 32, negrita: true, alinear: 'center' })
  })

  it('todas las herramientas nuevas las llevan las tareas', () => {
    const names = toolsFor(ctx).map((t) => t.name)
    for (const n of ['colab_objetos_crear', 'colab_marco_crear', 'colab_marco_cambiar', 'colab_marco_borrar', 'colab_comentario_responder', 'colab_comentario_resolver', 'colab_comentario_borrar', 'colab_reaccion']) expect(names).toContain(n)
  })
})

describe('pizarras para el Agente kywai (sin servidor MCP: van en su bucle)', () => {
  it('lleva las colab_* justas, que existen, y las ejecuta kywai como para Claude', async () => {
    const local = colabLocalTools(ctx)!
    expect(local).not.toBeNull()
    expect(local.defs.map((d) => d.name)).toEqual(COLAB_TOOLS.map((t) => t.name).filter((n) => COLAB_LOCAL_TOOLS.includes(n)))
    expect(local.defs).toHaveLength(COLAB_LOCAL_TOOLS.length)
    // Le caben en sus 16 k de contexto (con la conversación).
    expect(JSON.stringify(local.defs).length).toBeLessThan(16_000)
    expect(local.note).toMatch(/nunca mandes a Miro/)
    expect(await local.run('colab_pizarras', {})).toContain(PID)
  })

  it('sin kywai Cloud (self host) no lleva ninguna', () => {
    vi.stubEnv('KYWAI_VOZ_URL', '')
    expect(colabLocalTools(ctx)).toBeNull()
  })
})
