import { describe, expect, it } from 'vitest'
import { alternarFijada, panelTrabajo } from './espacioTrabajo'

describe('panel Espacio de trabajo', () => {
  it('en un proyecto nuevo solo sale Archivos y lo demás espera en «Añadir al panel»', () => {
    const p = panelTrabajo({}, [])
    expect(p.entorno).toEqual(['files'])
    expect(p.trabajo).toEqual([])
    expect(p.sinUsar).toEqual(['memory', 'team', 'tasks', 'results', 'board', 'routines', 'secrets'])
  })

  it('se arma con lo que crean los agentes', () => {
    const p = panelTrabajo({ tasks: 3, results: 1, memory: 2 }, [])
    expect(p.entorno).toEqual(['files', 'memory'])
    expect(p.trabajo).toEqual(['tasks', 'results'])
    expect(p.sinUsar).toEqual(['team', 'board', 'routines', 'secrets'])
  })

  it('lo fijado y lo abierto salen aunque estén vacíos', () => {
    const p = panelTrabajo({}, ['secrets'], 'board')
    expect(p.trabajo).toEqual(['board', 'secrets'])
    expect(p.sinUsar).not.toContain('board')
  })

  it('Mods solo existe si hay mods con paneles', () => {
    expect(panelTrabajo({}, []).sinUsar).not.toContain('mods')
    expect(panelTrabajo({ mods: 1 }, []).trabajo).toContain('mods')
  })

  it('fijar y quitar', () => {
    expect(alternarFijada(['tasks'], 'board')).toEqual(['tasks', 'board'])
    expect(alternarFijada(['tasks', 'board'], 'tasks')).toEqual(['board'])
  })
})
