import { existsSync, mkdtempSync, promises as fsp, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import * as store from './projects'

let root = ''
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'kywai-borrar-'))
  store.initProjects(root)
})
afterEach(() => {
  vi.useRealTimers()
  rmSync(root, { recursive: true, force: true })
})

test('un proyecto que se lee y se guarda a mitad del borrado no vuelve', async () => {
  const p = store.createProject('BBDD')
  const { dirs } = store.forgetProject(p.id, true)
  // La pantalla lo tiene abierto y pregunta por él mientras se borra la carpeta.
  expect(() => store.getProject(p.id)).toThrow('Proyecto no encontrado')
  expect(store.listProjects()).toEqual([])
  await fsp.rm(dirs[0]!, { recursive: true, force: true })
  store.projectRemovalDone(p.id)
  vi.useFakeTimers()
  store.scheduleSave(p.id)
  vi.runAllTimers()
  expect(() => store.getProject(p.id)).toThrow('Proyecto no encontrado')
  expect(store.listProjects()).toEqual([])
  expect(existsSync(dirs[0]!)).toBe(false)
})

test('si la carpeta no se pudo borrar, el proyecto se vuelve a ver', () => {
  const p = store.createProject('BBDD')
  store.forgetProject(p.id, true)
  store.projectRemovalDone(p.id)
  expect(store.listProjects().map((x) => x.name)).toEqual(['BBDD'])
})
