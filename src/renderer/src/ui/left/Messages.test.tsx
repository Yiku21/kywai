import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Artifact, ChatMessage, Task, TraceEntry, WorkTodo } from '@shared/types'

// Motor de escritorio simulado: solo registra lo que se le pide.
const fake = vi.hoisted(() => {
  const calls: string[] = []
  const trace: TraceEntry[] = []
  const methods: Record<string, (...args: unknown[]) => Promise<unknown>> = {
    getTaskTrace: async (id) => {
      calls.push(`trace:${id}`)
      return trace
    },
    approvePlan: async (p, m) => void calls.push(`approve:${p}:${m}`),
    rejectPlan: async (p, m) => void calls.push(`reject:${p}:${m}`),
    decideRoutineProposal: async (p, m, a) => void calls.push(`routine:${p}:${m}:${String(a)}`),
    conectarAppPedida: async (id, act) => {
      calls.push(`app:${id}:${String(act)}`)
      return 'https://notion.test/entrar'
    },
    openExternal: async (url) => void calls.push(`ext:${url}`),
    actInbox: async (id, a) => void calls.push(`inbox:${id}:${a}`),
    rateMessage: async (p, m, r) => void calls.push(`rate:${p}:${m}:${String(r)}`),
    openPath: async (p, rel) => void calls.push(`open:${p}:${rel}`),
    downloadArtifacts: async (p, ids) => void calls.push(`download:${p}:${(ids as string[]).join(',')}`),
    sendMessage: async (input) => {
      calls.push(`send:${JSON.stringify(input)}`)
      return { runId: 'r-edit' }
    },
    switchMessageVersion: async (p, m, to) => void calls.push(`version:${p}:${m}:${String(to)}`),
    forkConversation: async (p, c, from) => {
      calls.push(`fork:${p}:${c}:${JSON.stringify(from)}`)
      return 'c-copia'
    },
    openConversation: async (p, c) => {
      calls.push(`openConv:${p}:${c}`)
      return { opened: c }
    }
  }
  ;(window as unknown as { cowork: unknown }).cowork = new Proxy(methods, {
    get: (t, k: string) => t[k] ?? (async () => undefined)
  })
  return { calls, trace }
})

import { DEFAULT_AGENTS } from '@shared/defaults'
import { plushImage } from '@/lib/plush'
import { useCowork } from '@/store/cowork'
import dot from '../common/DotMatrix.module.css'
import u from '../common/ui.module.css'
import { ChatView } from './ChatView'
import { MessageItem } from './Messages'
import s from './Messages.module.css'
import { useComposer } from './composerStore'

let root: Root
let host: HTMLDivElement

const art = (id: string, relPath: string): Artifact => ({
  id,
  projectId: 'p1',
  agentId: 'codex',
  name: relPath.split('/').pop()!,
  relPath,
  kind: 'image',
  size: 10,
  createdAt: 1
})

async function show(message: ChatMessage, artifacts: Artifact[] = []): Promise<void> {
  const s = useCowork.getState()
  useCowork.setState({
    mode: 'live',
    live: { ...s.live, messages: [message], artifacts: Object.fromEntries(artifacts.map((a) => [a.id, a])) }
  })
  await act(async () => root.render(<MessageItem message={message} />))
}

const button = (text: string): HTMLButtonElement =>
  [...host.querySelectorAll('button')].find((b) => b.textContent?.includes(text) || b.getAttribute('aria-label') === text) as HTMLButtonElement

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  fake.calls.length = 0
  fake.trace.length = 0
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
})

describe('chat del escritorio', () => {
  const proposal: ChatMessage = {
    id: 'm1',
    projectId: 'p1',
    runId: 'r1',
    author: { type: 'agent', agentId: 'hermes' },
    text: 'He entendido que quieres una web.',
    createdAt: 1,
    proposal: {
      status: 'pending',
      request: 'Hazme una web',
      tasks: [
        { key: 'web', title: 'Programar la web', description: 'Crea index.html', agentId: 'codex', difficulty: 'medium', dependsOn: [], deliverable: 'file' },
        { key: 'test', title: 'Probarla', description: 'Pruebas', agentId: 'claude', difficulty: 'easy', dependsOn: ['web'], deliverable: 'text' }
      ]
    }
  }

  it('«Revisar seguridad» lanza /seguridad rápida y «Ahora no» deja de ofrecerlo en ese proyecto', async () => {
    localStorage.removeItem('kywai.revisarSeguridad.p1')
    const offer: ChatMessage = { id: 'ms', projectId: 'p1', runId: 'r9', author: { type: 'system' }, text: 'Esto tiene pagos. ¿Reviso la seguridad antes de publicarlo?', createdAt: 1, securityOffer: { surfaces: ['pagos'] } }
    await show(offer)
    expect(host.querySelector('[data-testid="security-offer"]')?.textContent).toContain('Esto tiene pagos')
    await act(async () => button('Revisar seguridad').click())
    expect(fake.calls.some((c) => c.startsWith('send:') && c.includes('"text":"/seguridad rápida"'))).toBe(true)
    expect(button('Revisión pedida').disabled).toBe(true)
    await act(async () => root.render(<MessageItem key="ms2" message={{ ...offer, id: 'ms2' }} />))
    await act(async () => button('Ahora no').click())
    expect(host.querySelector('[data-testid="security-offer"]')).toBeNull()
    expect(localStorage.getItem('kywai.revisarSeguridad.p1')).toBe('no')
    localStorage.removeItem('kywai.revisarSeguridad.p1')
  })

  it('«Crear pruebas» pide las pruebas de esos archivos y «Ahora no» deja de ofrecerlo en ese proyecto', async () => {
    localStorage.removeItem('kywai.crearPruebas.p1')
    const offer: ChatMessage = { id: 'mt', projectId: 'p1', runId: 'r9', author: { type: 'system' }, text: 'Cambió src/portes.ts y no hay pruebas nuevas. ¿Las creo?', createdAt: 1, testsOffer: { files: ['src/portes.ts'] } }
    await show(offer)
    await act(async () => button('Crear pruebas').click())
    expect(fake.calls.some((c) => c.startsWith('send:') && c.includes('Crea las pruebas que faltan') && c.includes('src/portes.ts'))).toBe(true)
    expect(button('Pruebas pedidas').disabled).toBe(true)
    await act(async () => root.render(<MessageItem key="mt2" message={{ ...offer, id: 'mt2' }} />))
    await act(async () => button('Ahora no').click())
    expect(host.querySelector('[data-testid="tests-offer"]')).toBeNull()
    expect(localStorage.getItem('kywai.crearPruebas.p1')).toBe('no')
    localStorage.removeItem('kywai.crearPruebas.p1')
  })

  it('las comprobaciones en rojo del PR dicen qué falló y solo piden el arreglo con «Hacerlo»', async () => {
    await show({ id: 'mc', projectId: 'p1', author: { type: 'system' }, text: 'Fallan las comprobaciones del PR #7\n- pruebas: src/a.ts:4 — error', createdAt: 1, ciOffer: { number: 7, request: 'Arregla el PR 7' } })
    expect(host.textContent).toContain('src/a.ts:4')
    expect(fake.calls.some((c) => c.includes('Arregla el PR 7'))).toBe(false)
    await act(async () => button('Hacerlo').click())
    expect(fake.calls.some((c) => c.startsWith('send:') && c.includes('Arregla el PR 7'))).toBe(true)
    expect(button('Encargado').disabled).toBe(true)
  })

  it('un mensaje directo a un agente dice a quién fue y que no pasó por Hermes', async () => {
    await show({ id: 'md', projectId: 'p1', runId: 'r8', author: { type: 'user' }, text: 'hola', createdAt: 1, direct: { agentId: 'qwen', name: 'Qwen' } })
    expect(host.textContent).toContain('Tú → Qwen (directo, sin coordinador)')
    expect(host.querySelector('p')?.textContent).toBe('hola')
  })

  it('la orden que lanzó quien coordina dice quién la lanzó, no «Tú»', async () => {
    await show({ id: 'ml', projectId: 'p1', runId: 'r10', author: { type: 'user' }, text: '/miniatura vertical', createdAt: 1, launchedBy: { agentId: 'hermes', name: 'Hermes' } })
    expect(host.textContent).toContain('Orden lanzada por Hermes')
    expect(host.textContent).not.toContain('Tú')
    expect(host.textContent).toContain('/miniatura vertical')
  })

  it('una app que falta se conecta desde el chat, y crear y enviar es un botón aparte', async () => {
    const m: ChatMessage = {
      id: 'm-app',
      projectId: 'p1',
      author: { type: 'agent', agentId: 'codex' },
      text: 'Necesito usar Notion para seguir: crear la página',
      createdAt: 1,
      appAsk: { inboxId: 'i1', slug: 'notion', name: 'Notion', via: 'directa', act: true, connected: false, state: 'pending' }
    }
    await show(m)
    await act(async () => button('Solo para leer').click())
    expect(fake.calls).toEqual(['app:i1:false', 'ext:https://notion.test/entrar'])
    expect(host.textContent).toContain('Autoriza Notion')
    // Falló: se dice y vuelven los botones.
    await show({ ...m, appAsk: { ...m.appAsk!, error: 'No se dio permiso' } })
    expect(host.textContent).toContain('No se dio permiso')
    await act(async () => button('Conectar y dejar que cree y envíe').click())
    expect(fake.calls).toContain('app:i1:true')
    await act(async () => button('Ahora no').click())
    expect(fake.calls.at(-1)).toBe('inbox:i1:app-decline')
    await show({ ...m, appAsk: { ...m.appAsk!, state: 'connected' } })
    expect(host.textContent).toContain('Notion ya está conectada')
  })

  it('un mensaje que lanzó una rutina lleva «Rutina: <nombre>» y sus datos externos van plegados', async () => {
    await show({
      id: 'mr',
      projectId: 'p1',
      runId: 'r9',
      author: { type: 'user' },
      text: 'Revisa el PR que llega\n\n---\nDatos recibidos por el webhook de esta rutina…\n<<<DATOS_EXTERNOS_x\n{"number":7}\nDATOS_EXTERNOS_x>>>',
      createdAt: 1,
      routine: { id: 'rx', name: 'Revisar PRs' }
    })
    expect(host.textContent).toContain('Rutina: Revisar PRs')
    expect(host.textContent).not.toContain('Tú')
    expect(host.querySelector('p')?.textContent).toBe('Revisa el PR que llega')
    const details = host.querySelector('details')!
    expect(details.querySelector('summary')?.textContent).toBe('Datos que trajo la rutina')
    expect(details.querySelector('pre')?.textContent).toContain('{"number":7}')
  })

  it('el plan propuesto espera tu visto bueno: cada tarea con su agente y los botones avisan al motor', async () => {
    await show(proposal)
    expect(host.textContent).toContain('Plan propuesto: espera tu visto bueno')
    expect(host.textContent).toContain('2 agentes · 2 tareas')
    expect(host.textContent).toContain('Programar la web')
    expect(host.textContent).toContain('tras 1')
    await act(async () => button('Aprobar y empezar').click())
    expect(fake.calls).toEqual(['approve:p1:m1'])
    await act(async () => button('Descartar').click())
    expect(fake.calls).toEqual(['approve:p1:m1', 'reject:p1:m1'])
  })

  it('la rutina que propone Hermes se crea, se cambia en el cuadro de texto o se descarta', async () => {
    const m: ChatMessage = {
      id: 'm9',
      projectId: 'p1',
      runId: 'r9',
      author: { type: 'agent', agentId: 'hermes' },
      text: '¿Lo dejo programado?',
      createdAt: 1,
      routineProposal: { status: 'pending', name: 'Revisa los PR', request: 'revisa los PR abiertos', trigger: { type: 'daily', time: '08:30' }, command: '/rutina cada día a las 8:30: revisa los PR abiertos' }
    }
    await show(m)
    expect(host.textContent).toContain('Rutina propuesta: Revisa los PR')
    expect(host.textContent).toContain('Cada día a las 08:30')
    await act(async () => button('Crear rutina').click())
    await act(async () => button('Descartar').click())
    expect(fake.calls).toEqual(['routine:p1:m9:create', 'routine:p1:m9:dismiss'])
    await act(async () => button('Cambiar').click())
    expect(useComposer.getState().text).toBe('/rutina cada día a las 8:30: revisa los PR abiertos')
    // Creada: sin botones de decidir, con «Ver en Rutinas».
    await show({ ...m, routineProposal: { ...m.routineProposal!, status: 'created', routineId: 'r1' } })
    expect(host.textContent).toContain('Rutina creada: Revisa los PR')
    expect(button('Crear rutina')).toBeUndefined()
    await act(async () => button('Ver en Rutinas').click())
    expect(useCowork.getState().leftTab).toBe('routines')
  })

  it('un plan cambiado o descartado se queda plegado y sin botones', async () => {
    await show({ ...proposal, proposal: { ...proposal.proposal!, status: 'revised' } })
    expect(host.textContent).toContain('Plan cambiado por tu respuesta')
    expect(button('Aprobar y empezar')).toBeUndefined()
    await show({ ...proposal, proposal: { ...proposal.proposal!, status: 'rejected' } })
    expect(host.textContent).toContain('Plan descartado')
  })

  it('una imagen entregada sale como miniatura (como en Claude): clic la abre y la flecha la descarga, sin barra debajo', async () => {
    const arts = [art('a1', 'artifacts/imagenes/perro-en-la-playa.png')]
    await show({ id: 'm3', projectId: 'p1', author: { type: 'agent', agentId: 'codex' }, text: 'Aquí la tienes.', createdAt: 3, artifactIds: ['a1'] }, arts)
    expect(host.querySelector('ul[aria-label="Resultados"] img')).not.toBeNull()
    expect(host.textContent).toContain('PNG')
    expect(host.textContent).toContain('perro-en-la-playa.png')
    // Ya no sale la fila con «Abrir» y «Creado por» debajo.
    expect(button('Abrir perro-en-la-playa.png')).toBeUndefined()
    await act(async () => button('Descargar perro-en-la-playa.png').click())
    expect(fake.calls.at(-1)).toBe('download:p1:a1')
    await act(async () => button('Ver perro-en-la-playa.png').click())
    expect(useCowork.getState().preview?.items[0]?.name).toBe('perro-en-la-playa.png')
  })

  it('un vídeo y un PDF también salen como miniatura con su etiqueta', async () => {
    const arts = [art('v1', 'artifacts/video/anuncio.mp4'), art('d1', 'artifacts/informe.pdf')]
    await show({ id: 'm6', projectId: 'p1', author: { type: 'agent', agentId: 'codex' }, text: 'Listo.', createdAt: 3, artifactIds: ['v1', 'd1'] }, arts)
    expect(host.querySelector('ul[aria-label="Resultados"] video')).not.toBeNull()
    expect(host.textContent).toContain('MP4')
    expect(host.textContent).toContain('PDF')
    expect(button('Abrir informe.pdf')).toBeUndefined()
    await act(async () => button('Ver informe.pdf').click())
    expect(useCowork.getState().preview?.items.map((x) => x.name)).toEqual(['anuncio.mp4', 'informe.pdf'])
    expect(useCowork.getState().preview?.index).toBe(1)
    await act(async () => button('Descargar informe.pdf').click())
    expect(fake.calls.at(-1)).toBe('download:p1:d1')
  })

  it('bajo un vídeo ya no salen «Publicar en redes» ni «Editar vídeo» (kywai ya no publica ni edita vídeos)', async () => {
    await show({ id: 'mv', projectId: 'p1', author: { type: 'agent', agentId: 'codex' }, text: 'Listo.', createdAt: 3, artifactIds: ['v1'] }, [art('v1', 'artifacts/video/anuncio.mp4')])
    expect(button('Publicar en redes')).toBeUndefined()
    expect(button('Editar vídeo')).toBeUndefined()
    expect(host.textContent).not.toContain('¿Lo publico o lo edito?')
  })

  it('una tanda de hasta 4 imágenes sale en una fila de miniaturas, sin carpeta', async () => {
    const arts = [art('a1', 'artifacts/conceptos/01.png'), art('a2', 'artifacts/conceptos/02.png'), art('a3', 'artifacts/conceptos/03.png')]
    await show({ id: 'm2', projectId: 'p1', author: { type: 'agent', agentId: 'codex' }, text: 'Listo.', createdAt: 2, artifactIds: arts.map((a) => a.id) }, arts)
    expect(host.querySelectorAll('ul[aria-label="Resultados"] img').length).toBe(3)
    expect(host.textContent).not.toContain('3 archivos · 3 imágenes')
    await act(async () => button('Descargar 02.png').click())
    expect(fake.calls.at(-1)).toBe('download:p1:a2')
  })

  it('con más de 4 entregables van juntos en una carpeta plegada que se despliega', async () => {
    const arts = ['01', '02', '03', '04', '05'].map((n, i) => art(`a${i + 1}`, `artifacts/conceptos/${n}.png`))
    await show({ id: 'm2', projectId: 'p1', author: { type: 'agent', agentId: 'codex' }, text: 'Listo.', createdAt: 2, artifactIds: arts.map((a) => a.id) }, arts)
    expect(host.textContent).toContain('conceptos')
    expect(host.textContent).toContain('5 archivos · 5 imágenes')
    // Las 4 primeras se ven como miniatura encima de la carpeta.
    expect(host.querySelectorAll('ul[aria-label="Resultados"] img').length).toBe(4)
    const toggle = host.querySelector('button[aria-expanded]') as HTMLButtonElement
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    await act(async () => toggle.click())
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    expect(host.textContent).toContain('05.png')
    expect(host.querySelectorAll('ul[aria-label^="Archivos de"] li').length).toBe(5)
    await act(async () => button('Abrir carpeta').click())
    expect(fake.calls).toEqual(['open:p1:artifacts/conceptos'])
    await act(async () => button('Descargar conceptos como zip').click())
    expect(fake.calls.at(-1)).toBe('download:p1:a1,a2,a3,a4,a5')
  })

  it('con efectos ambientales reducidos conserva el movimiento del chat y el progreso', async () => {
    const before = useCowork.getState()
    vi.stubGlobal('ResizeObserver', class {
      observe() {}
      disconnect() {}
    })
    const task: Task = {
      id: 't-motion', projectId: 'p1', runId: 'r-motion', agentId: 'codex', title: 'Probar animaciones',
      description: '', difficulty: 'easy', createdAt: 1, artifactIds: [], dependsOn: [],
      status: 'running', phase: 'work', lastActivity: 'Ejecutando una prueba'
    }
    const work: ChatMessage = {
      id: 'm-motion', projectId: 'p1', runId: 'r-motion', author: { type: 'agent', agentId: 'codex' }, text: '',
      createdAt: 4, streaming: true,
      work: { taskId: task.id, title: task.title, status: 'running', steps: [] }
    }
    const request: ChatMessage = {
      id: 'm-request', projectId: 'p1', runId: 'r-motion', author: { type: 'user' }, text: 'Prueba el modo ahorro', createdAt: 5
    }
    try {
      useCowork.setState({
        mode: 'live', reducedEffects: true,
        live: { ...before.live, messages: [work, request], tasks: { [task.id]: task }, activeRunIds: ['r-motion'] }
      })
      await act(async () => root.render(<ChatView />))

      // El paso de ahora gira en la lista y el pie dice quién trabaja, como en Claude.
      expect(host.querySelector(`.${s.todoSpin}.${u.spin}`)).not.toBeNull()
      expect(host.querySelector(`.${s.liveLine}`)?.textContent).toContain('Codex está trabajando')
      const indicators = [...host.querySelectorAll('[role="status"] [data-pattern]')]
      expect(indicators).toHaveLength(3)
      for (const indicator of indicators) expect(indicator.classList.contains(dot.still)).toBe(false)

      await act(async () => useCowork.setState((state) => ({
        live: { ...state.live, messages: [{ ...work, text: 'La prueba está en marcha.' }, request] }
      })))
      expect(host.querySelector(`.${s.streaming}`)?.textContent).toContain('La prueba está en marcha.')
    } finally {
      await act(async () => {
        root.render(null)
        useCowork.setState(before)
      })
      vi.unstubAllGlobals()
    }
  })

  it('mientras trabaja, el chat enseña en corto qué hace y todo lo demás se despliega en tres niveles', async () => {
    const work: ChatMessage = {
      id: 'w1',
      projectId: 'p1',
      runId: 'r1',
      author: { type: 'agent', agentId: 'codex' },
      text: '',
      createdAt: 4,
      work: {
        taskId: 't1',
        title: 'Arreglar el formulario',
        status: 'running',
        steps: [
          { kind: 'note', text: 'Reviso cómo valida el formulario.' },
          {
            kind: 'tools',
            summary: 'Ejecutó un comando y leyó un archivo',
            items: ['Leyendo src/form.ts', 'Ejecutando: npm test'],
            failed: 1,
            refs: [
              { id: '1-1', tool: 'read', ok: true },
              { id: '1-2', tool: 'command', ok: false }
            ]
          },
          { kind: 'note', text: 'Falla una prueba: arreglo la comprobación del correo.' },
          { kind: 'tools', summary: 'Editó un archivo', items: ['Editando src/form.ts'], add: 3, del: 1, refs: [{ id: '1-3', tool: 'edit', ok: true, add: 3, del: 1 }] }
        ],
        totals: { summary: 'Ejecutó un comando, leyó un archivo y editó un archivo', failed: 1, add: 3, del: 1 }
      }
    }
    fake.trace.push(
      { id: '1-2', ts: 2, kind: 'tool', tool: 'command', title: 'Ejecutando: npm test', body: 'npm test', output: '1 failed: email', ok: false },
      { id: '1-3', ts: 3, kind: 'tool', tool: 'edit', title: 'Editando src/form.ts', body: 'src/form.ts\n\n- const ok = false\n+ const ok = valid(email)', ok: true }
    )
    const s = useCowork.getState()
    useCowork.setState({ live: { ...s.live, tasks: { t1: { id: 't1', status: 'running', lastActivity: 'Comprobando el correo' } as never } } })
    await show(work)

    // Como en Claude: lo que cuenta, en orden, con cada grupo de herramientas en una línea que se despliega; la tarea
    // como único paso de la lista (el agente no escribió la suya) y al pie quién trabaja. Sin etapas ni reloj.
    expect(host.textContent).toContain('Reviso cómo valida el formulario.')
    expect(host.textContent).toContain('Falla una prueba: arreglo la comprobación del correo.')
    expect(host.textContent).toContain('Ejecutó un comando y leyó un archivo')
    expect(host.textContent).toContain('1 con error')
    expect(host.textContent).toContain('+3')
    expect(host.textContent).toContain('−1')
    expect(host.querySelector('ul[aria-label="Lista de pasos"]')?.textContent).toBe('Arreglar el formulario')
    expect(host.textContent).toContain('Codex está trabajando')
    expect(host.textContent).not.toContain('Trabajando')
    expect(host.textContent).not.toContain('Comprobando el correo')
    expect(host.textContent).not.toContain('Ejecutando: npm test')
    expect(fake.calls).toEqual([])

    // Cada grupo de herramientas se despliega y cada herramienta, con su detalle, que se pide al registro de la tarea.
    await act(async () => button('Ejecutó un comando y leyó un archivo').click())
    expect(host.textContent).toContain('Ejecutando: npm test')
    await act(async () => button('Ejecutando: npm test').click())
    expect(fake.calls).toContain('trace:t1')
    expect(host.textContent).toContain('$ npm test')
    expect(host.textContent).toContain('1 failed: email')
    await act(async () => button('Editó un archivo').click())
    await act(async () => button('Editando src/form.ts').click())
    expect(host.textContent).toContain('+ const ok = valid(email)')

    // Al acabar: la frase del principio, la lista tachada y lo demás en una línea; su resultado, en el mismo mensaje.
    await show({ ...work, text: 'Listo: ya valida el correo.', work: { ...work.work!, status: 'done' } })
    expect(host.textContent).toContain('Reviso cómo valida el formulario.')
    expect(host.querySelector('ul[aria-label="Lista de pasos"] s')?.textContent).toBe('Arreglar el formulario')
    expect(host.textContent).toContain('Listo: ya valida el correo.')
    expect(host.textContent).not.toContain('está trabajando')
    expect(host.textContent).not.toContain('Falla una prueba')
    await act(async () => button('Ejecutó un comando, leyó un archivo y editó un archivo').click())
    expect(host.textContent).toContain('Falla una prueba: arreglo la comprobación del correo.')
    // El registro completo se abre desde abajo.
    await act(async () => button('Abrir el registro completo').click())
    expect(useCowork.getState().trace?.taskId).toBe('t1')
  })

  it('la lista de pasos del agente se tacha y enseña cinco alrededor del paso de ahora', async () => {
    const todo = ['Leer el código', 'Escribir la prueba', 'Arreglar el fallo', 'Pasar las pruebas', 'Revisar estilos', 'Subir la rama', 'Abrir el PR'].map(
      (text, i): WorkTodo => ({ text, state: i < 3 ? 'done' : i === 3 ? 'active' : 'pending' })
    )
    const work: ChatMessage = {
      id: 'w-todo', projectId: 'p1', runId: 'r1', author: { type: 'agent', agentId: 'claude' }, text: '', createdAt: 4,
      work: { taskId: 't-todo', title: 'Arreglar el fallo', status: 'running', steps: [{ kind: 'note', text: 'Primero leo el código.' }], todo }
    }
    const st = useCowork.getState()
    useCowork.setState({ live: { ...st.live, tasks: { 't-todo': { id: 't-todo', status: 'running', agentId: 'claude' } as never } } })
    await show(work)
    const items = () => [...host.querySelectorAll('ul[aria-label="Lista de pasos"] li')].map((li) => li.textContent)
    expect(items()).toEqual(['Escribir la prueba', 'Arreglar el fallo', 'Pasar las pruebas', 'Revisar estilos', 'Subir la rama'])
    expect(host.querySelectorAll('ul[aria-label="Lista de pasos"] s')).toHaveLength(2)
    expect(host.querySelector(`.${s.todoNow}`)?.textContent).toBe('Pasar las pruebas')
    await act(async () => button('Mostrar 2 más').click())
    expect(items()).toHaveLength(7)
    await act(async () => button('Mostrar menos').click())
    expect(items()).toHaveLength(5)
  })

  it('Hermes conserva su robot al coordinar y la mascota de kywai sigue siendo verde con otros agentes', async () => {
    const { config } = useCowork.getState()
    try {
      useCowork.setState({ config: { ...config, agents: DEFAULT_AGENTS, plannerOrder: ['hermes'] } })
      const msg = { id: 'avatar', projectId: 'p1', text: 'Hola', createdAt: 1, coordinated: true }
      await show({ ...msg, author: { type: 'agent', agentId: 'hermes' } })
      expect(host.querySelector('[data-mood]')?.innerHTML).toContain(plushImage('hermes', 56))
      expect(host.querySelector('[data-mood]')?.getAttribute('title')).toContain('Hermes')
      await show({ ...msg, author: { type: 'agent', agentId: 'claude' } })
      expect(host.querySelector('[data-mood]')?.innerHTML).toContain(plushImage('cotorra', 56))
    } finally {
      act(() => useCowork.setState({ config }))
    }
  })

  it('el trabajo de una orden de kywai («/crecer»…) sale firmado «kywai · con …» y con la cotorra; sin orden, con el agente', async () => {
    const work: ChatMessage = {
      id: 'k1',
      projectId: 'p1',
      runId: 'r-orden',
      author: { type: 'agent', agentId: 'codex' },
      text: '',
      createdAt: 4,
      work: { taskId: 'tk', title: 'Turno de noche del Instagram', status: 'running', steps: [] }
    }
    await show({ ...work, viaKywai: true })
    const name = host.querySelector('[class*="name"]')?.textContent ?? ''
    expect(name).toMatch(/^kywai · con /)
    expect(host.querySelector('[data-coordinator]')).not.toBeNull()
    // Trabajan juntos: salen los dos avatares (la cotorra y el robot del agente).
    expect(host.querySelectorAll('[data-partner]').length).toBe(1)
    // Sin orden de kywai, el agente firma como siempre.
    await show(work)
    expect(host.querySelector('[data-partner]')).toBeNull()
    expect(host.querySelector('[class*="name"]')?.textContent ?? '').not.toContain('kywai · con')
    expect(host.querySelector('[data-coordinator]')).toBeNull()
  })

  it('un resultado terminado se puede valorar con 👍/👎 y volver a pulsarlo lo quita; mientras trabaja, no', async () => {
    const done: ChatMessage = {
      id: 'w2',
      projectId: 'p1',
      runId: 'r1',
      author: { type: 'agent', agentId: 'codex' },
      text: 'Listo: ya valida el correo.',
      createdAt: 5,
      work: { taskId: 't2', title: 'Arreglar el formulario', status: 'done', steps: [] }
    }
    await show(done)
    await act(async () => button('Me sirvió').click())
    expect(fake.calls).toEqual(['rate:p1:w2:up'])
    await show({ ...done, rating: 'up' })
    expect(host.textContent).toContain('Te sirvió')
    await act(async () => button('Me sirvió').click())
    expect(fake.calls).toEqual(['rate:p1:w2:up', 'rate:p1:w2:null'])
    await act(async () => button('No me sirvió').click())
    expect(fake.calls.at(-1)).toBe('rate:p1:w2:down')
    await show({ ...done, text: '', work: { ...done.work!, status: 'running' } })
    expect(button('Me sirvió')).toBeUndefined()
  })

  it('clic derecho en un mensaje tuyo → Editar: se cambia en su sitio y se reenvía en el mismo chat (editOf)', async () => {
    const mine: ChatMessage = { id: 'u7', projectId: 'p1', author: { type: 'user' }, text: 'Haz la web en azul', createdAt: 7 }
    await show(mine)
    const item = (text: string) => [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((b) => b.textContent?.includes(text))
    await act(async () => host.querySelector('article')!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 10, clientY: 10 })))
    expect(item('Copiar')).toBeTruthy()
    expect(item('Bifurcar desde aquí')).toBeTruthy()
    await act(async () => item('Editar')!.click())
    const box = host.querySelector('textarea')!
    expect(box.value).toBe('Haz la web en azul')
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!
    await act(async () => {
      setter.call(box, 'Haz la web en verde')
      box.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => button('Enviar').click())
    await act(async () => new Promise((r) => setTimeout(r, 0)))
    expect(fake.calls).toEqual(['send:{"projectId":"p1","text":"Haz la web en verde","filePaths":[],"editOf":"u7"}'])
    expect(useComposer.getState().editing).toBeNull()
    expect(fake.calls.some((c) => c.startsWith('fork'))).toBe(false)
  })

  it('el lápiz de tu mensaje abre la edición en su sitio, y Escape la cancela sin enviar nada', async () => {
    const mine: ChatMessage = { id: 'u8', projectId: 'p1', author: { type: 'user' }, text: 'Pon el logo arriba', createdAt: 8 }
    await show(mine)
    await act(async () => button('Editar').click())
    const box = host.querySelector('textarea')!
    expect(box.value).toBe('Pon el logo arriba')
    await act(async () => box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })))
    expect(host.querySelector('textarea')).toBeNull()
    expect(host.textContent).toContain('Pon el logo arriba')
    expect(fake.calls).toEqual([])
  })

  it('un mensaje tuyo editado enseña ‹ 2/2 › y las flechas piden la otra versión', async () => {
    const mine: ChatMessage = {
      id: 'u9',
      projectId: 'p1',
      author: { type: 'user' },
      text: 'Hazlo en verde',
      createdAt: 9,
      versions: { current: 1, others: [{ at: 0, messages: [{ id: 'u0', projectId: 'p1', author: { type: 'user' }, text: 'Hazlo en azul', createdAt: 1 }], tasks: [] }] }
    }
    await show(mine)
    expect(host.textContent).toContain('2/2')
    expect(button('Versión siguiente').disabled).toBe(true)
    await act(async () => button('Versión anterior').click())
    expect(fake.calls).toEqual(['version:p1:u9:0'])
  })

  it('«Supuse: …» sale aparte y «No era eso» prepara la respuesta a ese agente', async () => {
    const done: ChatMessage = {
      id: 'w10',
      projectId: 'p1',
      runId: 'r1',
      author: { type: 'agent', agentId: 'codex' },
      text: 'Listo: ya valida el correo.\n\nSupuse: que vale cualquier dominio.',
      createdAt: 10,
      work: { taskId: 't10', title: 'Formulario', status: 'done', steps: [] }
    }
    useComposer.getState().clear()
    useComposer.getState().setText('')
    await show(done)
    const note = host.querySelector('[data-testid="assumed-note"]')
    expect(note?.textContent).toContain('que vale cualquier dominio.')
    expect(host.textContent?.match(/vale cualquier dominio/g)).toHaveLength(1)
    await act(async () => button('No era eso').click())
    expect(useComposer.getState().replyTo?.messageId).toBe('w10')
    expect(useComposer.getState().text).toBe('No era eso: ')
    useComposer.getState().clear()
    await show({ ...done, text: 'Listo.' })
    expect(host.querySelector('[data-testid="assumed-note"]')).toBeNull()
  })

  it('clic derecho en una respuesta: Responder, Bifurcar desde aquí y 👍 desde el menú', async () => {
    const done: ChatMessage = {
      id: 'w9',
      projectId: 'p1',
      runId: 'r1',
      author: { type: 'agent', agentId: 'codex' },
      text: 'Listo: ya valida el correo.',
      createdAt: 9,
      work: { taskId: 't9', title: 'Formulario', status: 'done', steps: [] }
    }
    await show(done)
    const open = () => act(async () => host.querySelector('article')!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 10, clientY: 10 })))
    const item = (text: string) => [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((b) => b.textContent?.includes(text))
    await open()
    await act(async () => item('Responder a')!.click())
    expect(useComposer.getState().replyTo?.messageId).toBe('w9')
    // «Bifurcar» y «Me sirvió» se usan menos: van tras «Más opciones» (ley de Hick); su letra sigue valiendo.
    await open()
    expect(item('Me sirvió')).toBeUndefined()
    await act(async () => item('Más opciones')!.click())
    expect(item('Bifurcar desde aquí')).toBeTruthy()
    await act(async () => item('Me sirvió')!.click())
    expect(fake.calls).toContain('rate:p1:w9:up')
    useComposer.getState().clear()
  })

  it('el informe que ya cuenta la respuesta final sale plegado y se abre con «Ver informe completo»', async () => {
    const report: ChatMessage = { id: 'mf', projectId: 'p1', runId: 'r1', author: { type: 'agent', agentId: 'codex' }, text: 'INFORME LARGO', createdAt: 3, artifactIds: ['a9'], work: { taskId: 't1', title: 'Revisar la web', status: 'done', startedAt: 1, endedAt: 2, steps: [], folded: true } as unknown as ChatMessage['work'] }
    await show(report, [art('a9', 'artifacts/informe.png')])
    expect(host.textContent).not.toContain('INFORME LARGO')
    expect(host.textContent).not.toContain('informe.png')
    await act(async () => button('Ver informe completo').click())
    expect(host.textContent).toContain('INFORME LARGO')
    expect(host.textContent).toContain('informe.png')
    await act(async () => button('Ocultar informe').click())
    expect(host.textContent).not.toContain('INFORME LARGO')
    // Si te llevan a él desde un enlace, se abre solo.
    await act(async () => useCowork.setState({ focusMessage: { id: 'mf', terms: [], nonce: 1 } }))
    expect(host.textContent).toContain('INFORME LARGO')
    await act(async () => useCowork.setState({ focusMessage: null }))
  })

  it('la respuesta sobre un resultado ya mostrado lleva a él', async () => {
    await show({ id: 'mq', projectId: 'p1', author: { type: 'agent', agentId: 'hermes' }, text: 'Que va bien.', createdAt: 3, about: { messageId: 'mf', title: 'Revisar la web' } })
    const st = useCowork.getState()
    useCowork.setState({ live: { ...st.live, project: { id: 'p1' } as never } })
    await act(async () => button('Ver el resultado de «Revisar la web»').click())
    await vi.waitFor(() => expect(useCowork.getState().focusMessage?.id).toBe('mf'))
    useCowork.setState({ focusMessage: null, live: st.live })
  })

  it('en la conversación por voz no salen los tiempos ni el informe entero, tampoco en las de antes', async () => {
    const call = (lines: { who: 'user' | 'voice' | 'team'; text: string; runId?: string }[]): ChatMessage => ({ id: 'mv', projectId: 'p1', author: { type: 'system' }, text: '', createdAt: 3, liveTranscript: { lines } })
    await show(call([{ who: 'team', text: 'El equipo ha terminado «Costes». Su respuesta: DETALLE LARGO' }, { who: 'voice', text: 'Son 40 €.' }, { who: 'team', text: 'Tiempo hasta la primera voz: 0,50 s · 1,21 s' }]))
    expect(host.textContent).toContain('El equipo ha terminado «Costes».')
    expect(host.textContent).toContain('Son 40 €.')
    expect(host.textContent).not.toContain('DETALLE LARGO')
    expect(host.textContent).not.toContain('Tiempo hasta')
    await act(async () => button('Ver informe completo').click())
    expect(host.textContent).toContain('DETALLE LARGO')
  })

  it('un solo entregable se enseña tal cual', async () => {
    const one = [art('a9', 'artifacts/informe.png')]
    await show({ id: 'm3', projectId: 'p1', author: { type: 'agent', agentId: 'codex' }, text: 'Listo.', createdAt: 3, artifactIds: ['a9'] }, one)
    expect(host.textContent).toContain('informe.png')
    expect(host.querySelector('button[aria-expanded]')).toBeNull()
  })

  it('las imágenes adjuntas se ven en miniatura y, como los demás adjuntos, se abren en el panel de vista previa', async () => {
    useCowork.setState({ preview: null })
    await show({
      id: 'mu',
      projectId: 'p1',
      author: { type: 'user' },
      text: 'mira esto',
      createdAt: 1,
      attachments: [
        { id: 'f1', name: 'notas.md', relPath: 'attachments/notas.md', mime: 'text/markdown', size: 20 },
        { id: 'f2', name: 'captura.png', relPath: 'attachments/captura.png', mime: 'image/png', size: 300 }
      ]
    })
    const img = host.querySelector('img[alt="captura.png"]') as HTMLImageElement
    expect(img.getAttribute('src')).toBe('cowork://file/p1/attachments/captura.png')
    await act(async () => button('Ver notas.md').click())
    const p = useCowork.getState().preview!
    // Primero las imágenes (como se ven) y luego el resto; se abre el pulsado.
    expect(p.items.map((x) => x.name)).toEqual(['captura.png', 'notas.md'])
    expect(p.index).toBe(1)
    expect(fake.calls).toEqual([])
    // Si la miniatura no carga, vuelve a ser una ficha con su nombre.
    await act(async () => img.dispatchEvent(new Event('error')))
    expect(host.querySelector('img[alt="captura.png"]')).toBeNull()
    expect(button('Ver captura.png')).toBeDefined()
  })

  it('un entregable se abre en el panel de vista previa, con los demás del mensaje para pasar de uno a otro', async () => {
    useCowork.setState({ preview: null })
    const two = [art('a1', 'artifacts/web/index.html'), art('a2', 'artifacts/web/logo.png')]
    await show({ id: 'm4', projectId: 'p1', author: { type: 'agent', agentId: 'codex' }, text: 'Listo.', createdAt: 3, artifactIds: ['a1', 'a2'] }, two)
    await act(async () => (host.querySelector('button[aria-expanded]') as HTMLButtonElement).click())
    await act(async () => button('Abrir logo.png').click())
    const p = useCowork.getState().preview!
    expect(p.items.map((x) => x.relPath)).toEqual(['artifacts/web/index.html', 'artifacts/web/logo.png'])
    expect(p.index).toBe(1)
    expect(p.items[1].artifactId).toBe('a2')
  })

  it('el archivo pedido sale suelto y delante; los de trabajo, plegados en «Archivos de trabajo»', async () => {
    const list = [art('j1', 'api/a.json'), art('j2', 'api/b.json'), art('s1', 'scripts/generar_pdf.py'), art('p1', 'reporte-ghl.pdf')]
    await show({ id: 'm5', projectId: 'p1', author: { type: 'agent', agentId: 'claude' }, text: 'Listo.', createdAt: 4, artifactIds: list.map((a) => a.id) }, list)
    // El PDF (en miniatura) se puede abrir sin desplegar nada; los json no se ven hasta abrir la carpeta.
    expect(button('Ver reporte-ghl.pdf')).toBeDefined()
    expect(host.textContent).toContain('Archivos de trabajo')
    expect(host.textContent).not.toContain('a.json')
    await act(async () => (host.querySelector('button[aria-expanded]') as HTMLButtonElement).click())
    expect(host.textContent).toContain('a.json')
  })

  it('una tarea de programar no ofrece una descarga por archivo: el código va plegado y se baja en un solo zip', async () => {
    const code = ['main.py', 'models.py', 'seed.py', 'engine.py', 'layout.py', 'schemas.py'].map((n, i): Artifact => ({ ...art(`c${i}`, `app/${n}`), kind: 'code' }))
    const docs = ['README.md', 'arquitectura.md', 'convenciones.md', 'fases.md'].map((n, i): Artifact => ({ ...art(`d${i}`, `docs/${n}`), kind: 'markdown' }))
    const list = [...code, ...docs]
    await show({ id: 'm6', projectId: 'p1', author: { type: 'agent', agentId: 'codex' }, text: 'Listo.', createdAt: 5, artifactIds: list.map((a) => a.id) }, list)
    // Los documentos (más de tres) van en su carpeta; el código, en «Archivos de trabajo», sin verse hasta abrirla.
    expect(host.textContent).toContain('Archivos de trabajo · 6')
    expect(host.textContent).not.toContain('main.py')
    const work = [...host.querySelectorAll<HTMLButtonElement>('button[aria-expanded]')].find((b) => b.textContent?.includes('Archivos de trabajo'))!
    await act(async () => work.click())
    expect(host.textContent).toContain('main.py')
    // Ninguna fila de código lleva su propio «Descargar»; abajo, uno solo para todos.
    const downloads = [...host.querySelectorAll('button')].filter((b) => /Descargar/.test(b.textContent ?? ''))
    expect(downloads.map((b) => b.textContent)).toEqual(['Descargar como zip', 'Descargar como zip'])
  })
})

describe('nota de voz enviada al momento', () => {
  const voice = (over: Partial<ChatMessage>): ChatMessage => ({ id: 'v1', projectId: 'p1', author: { type: 'user' }, text: '', createdAt: Date.now(), voiceNote: 'transcribing', ...over })

  it('mientras se pasa a texto lo dice, y luego queda la marca con lo dicho', async () => {
    await show(voice({}))
    expect(host.querySelector('[role="status"]')?.textContent).toBe('Nota de voz · pasándola a texto…')
    await show(voice({ text: 'revisa el informe', voiceNote: 'sent' }))
    expect(host.textContent).toContain('revisa el informe')
    expect(host.textContent).toContain('Nota de voz')
    expect(host.querySelector('[role="status"]')).toBeNull()
  })

  it('si falló, o kywai se cerró a medias, dice que no se pudo', async () => {
    await show(voice({ voiceNote: 'failed' }))
    expect(host.textContent).toContain('no se pudo pasar a texto')
    await show(voice({ createdAt: Date.now() - 60 * 60_000 }))
    expect(host.textContent).toContain('no se pudo pasar a texto')
  })
})
