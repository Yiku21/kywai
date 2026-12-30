import { describe, expect, it } from 'vitest'
import { availableSteps, introSteps } from './introTourPasos'

describe('introducción guiada', () => {
  it('lo esencial es corto: bienvenida en el centro de Inicio, acaba en la caja de Inicio con «Enseñarme todo»', () => {
    const steps = introSteps()
    expect(steps[0].id).toBeUndefined()
    expect(steps[0].vista).toBe('inicio')
    expect(steps.length).toBeLessThanOrEqual(13)
    expect(steps.at(-1)?.id).toBe('inicio-escribir')
    expect(steps.at(-1)?.vista).toBe('inicio')
    expect(steps.at(-1)?.more).toBe(true)
    expect(steps.filter((s) => s.more)).toHaveLength(1)
    expect(steps.some((s) => s.settings)).toBe(false)
  })

  it('«Todo lo demás» trae el resto de botones y los Ajustes, sin repetir lo esencial', () => {
    const essential = new Set(introSteps('esencial').map((s) => s.id).filter((id) => id && id !== 'inicio-escribir'))
    const rest = introSteps('todo')
    expect(rest[0].id).toBeUndefined()
    expect(rest.at(-1)?.id).toBe('inicio-escribir')
    expect(rest.some((s) => s.more)).toBe(false)
    expect(rest.filter((s) => s.id && essential.has(s.id))).toEqual([])
    expect(introSteps('esencial').length + rest.length).toBeGreaterThan(30)
  })

  it('salta los sitios que no se ven', () => {
    const shown = new Set(['inicio-escribir', 'escribir'])
    const steps = availableSteps(introSteps(), { hasBackend: true, isVisible: (id) => shown.has(id) })
    expect(steps.map((s) => s.id)).toEqual([undefined, 'inicio-escribir', 'escribir', 'inicio-escribir'])
  })

  it('abre la sección de cada paso antes de mirar si se ve, y cada paso lleva su sección', () => {
    let vista = ''
    const where: Record<string, string> = {}
    const steps = availableSteps(introSteps(), {
      hasBackend: true,
      showVista: (v) => (vista = v),
      isVisible: (id) => ((where[id] ??= vista), true)
    })
    expect(where['inicio-proximo']).toBe('inicio')
    expect(where['pestanas']).toBe('chats')
    expect(steps.find((s) => s.id === 'pestanas')?.vista).toBe('chats')
    expect(steps.at(-1)?.vista).toBe('inicio')
  })

  it('con la cuenta arriba a la derecha no explica también la rueda ⚙', () => {
    const ids = (shown: string[]): Array<string | undefined> => availableSteps(introSteps(), { hasBackend: true, isVisible: (id) => shown.includes(id) }).map((s) => s.id)
    expect(ids(['cuenta', 'ajustes'])).toEqual([undefined, 'cuenta'])
    expect(ids(['ajustes'])).toEqual([undefined, 'ajustes'])
  })

  it('en el Modo demo no busca «Configurar agentes…»', () => {
    const ids = (live: boolean): Array<string | undefined> => availableSteps(introSteps('todo'), { hasBackend: true, live, isVisible: () => true }).map((s) => s.id)
    expect(ids(true)).toContain('configurar-agentes')
    expect(ids(false)).not.toContain('configurar-agentes')
  })

  it('sin motor no enseña las pestañas de Ajustes que no existen', () => {
    const tabs = (hasBackend: boolean): string[] =>
      availableSteps(introSteps('todo'), { hasBackend, isVisible: () => true })
        .map((s) => s.settings)
        .filter((x): x is NonNullable<typeof x> => !!x)
    expect(tabs(true)).toEqual(['general', 'look', 'sound', 'agents', 'agents', 'connectors', 'extensions', 'connection', 'advanced', 'about'])
    expect(tabs(false)).toEqual(['general', 'look', 'sound', 'connection', 'advanced', 'about'])
  })
})
