// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { runInNewContext } from 'node:vm'
import { describe, expect, it, vi } from 'vitest'

const clave = 'capacidad-privada-solo-para-esta-prueba'
const guion = readFileSync(resolve(__dirname, '../../../../src-tauri/src/ordenes.js'), 'utf8')
const volver = 'https://cuenta.kywai.app/?volver=espacio'

function cargar(iframe = false, href = 'https://abc.nube.kywai.app/chat', autorizar = true) {
  const asignar = vi.fn()
  const marco = {
    top: null as unknown,
    location: { href, assign: asignar },
    __KYWAI_ORDEN_NATIVA__: undefined as undefined | ((destino: unknown) => void),
    __KYWAI_AUTORIZAR_ORDENES__: undefined as undefined | ((capacidad: string) => void)
  }
  marco.top = iframe ? {} : marco
  const contexto = { window: marco }
  runInNewContext(guion, contexto)
  if (autorizar) marco.__KYWAI_AUTORIZAR_ORDENES__?.(clave)
  return { marco, asignar, contexto }
}

describe('guion real de inicio de Tauri', () => {
  it('solo el principal recibe el puente; también excluye iframes en WebView2', () => {
    const principal = cargar()
    const iframe = cargar(true, 'https://ejemplo.com/')
    expect(iframe.marco.__KYWAI_ORDEN_NATIVA__).toBeUndefined()
    expect(iframe.asignar).not.toHaveBeenCalled()
    principal.marco.__KYWAI_ORDEN_NATIVA__?.('https://actualizar-app.invalid/todo')
    expect(principal.asignar).toHaveBeenCalledWith('https://actualizar-app.invalid/todo#__kywai_orden=' + clave)
    expect(String(principal.marco.__KYWAI_ORDEN_NATIVA__)).not.toContain(clave)
  })

  it('no permite sacar la capacidad hacia una web ajena, ni manipulando las funciones de JavaScript', () => {
    const { marco, asignar, contexto } = cargar()
    runInNewContext('RegExp.prototype.exec = function () { return ["sí"]; };', contexto)
    for (const url of [
      'https://ejemplo.com/',
      'https://actualizar-app.invalid.ejemplo.com/todo',
      'https://actualizar-app.invalid@ejemplo.com/todo',
      'https://actualizar-app.invalid\\@ejemplo.com/todo',
      'https://actualizar-app.invalid/todo#otra',
      'javascript:alert(1)',
      { toString: () => 'https://ejemplo.com/' }
    ]) marco.__KYWAI_ORDEN_NATIVA__?.(url)
    expect(asignar).not.toHaveBeenCalled()
    marco.__KYWAI_ORDEN_NATIVA__?.('https://este-equipo.invalid/')
    expect(asignar).toHaveBeenCalledWith('https://este-equipo.invalid/#__kywai_orden=' + clave)
  })

  it('la redirección de un espacio antiguo solo se convierte en orden al cargar el principal de Mi cuenta', () => {
    expect(cargar(true, volver).asignar).not.toHaveBeenCalled()
    expect(cargar(false, volver).asignar).toHaveBeenCalledWith('https://volver-al-espacio.invalid/#__kywai_orden=' + clave)
  })

  it('conserva el pase y el origen de Manos libres y de los modelos de este ordenador, y la tecla de Pulsar para hablar', () => {
    const { marco, asignar } = cargar()
    for (const url of [
      'https://kywai-equipo.invalid/manos?on=1&origin=https%3A%2F%2Fabc.nube.kywai.app&pass=pase-de-prueba',
      'https://kywai-equipo.invalid/modelos?on=1&origin=https%3A%2F%2Fabc.nube.kywai.app&pass=pase-de-prueba',
      'https://kywai-equipo.invalid/microfono',
      'https://atajo-hablar.invalid/?tecla=Control%2BShift%2BK'
    ]) {
      marco.__KYWAI_ORDEN_NATIVA__?.(url)
      expect(asignar).toHaveBeenLastCalledWith(url + '#__kywai_orden=' + clave)
    }
  })

  it('toda la interfaz pide las funciones nativas por el puente: sin la capacidad, la ventana las rechaza', () => {
    const raiz = resolve(__dirname, '..')
    const sinPuente = readdirSync(raiz, { recursive: true, encoding: 'utf8' })
      .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f))
      .filter((f) => {
        const texto = readFileSync(resolve(raiz, f), 'utf8')
        return /https:\/\/[\w-]+\.invalid/.test(texto) && !texto.includes('pedirOrdenNativa(')
      })
    expect(sinPuente).toEqual([])
  })

  it('espera la autorización nativa sin perder órdenes de la interfaz durante la carga', () => {
    const { marco, asignar } = cargar(false, 'https://abc.nube.kywai.app/chat', false)
    marco.__KYWAI_ORDEN_NATIVA__?.('https://actualizar-app.invalid/estado')
    expect(asignar).not.toHaveBeenCalled()
    marco.__KYWAI_AUTORIZAR_ORDENES__?.(clave)
    expect(asignar).toHaveBeenCalledExactlyOnceWith('https://actualizar-app.invalid/estado#__kywai_orden=' + clave)
  })

  it('una página ajena principal tampoco recibe la capacidad en el guion de inicio', () => {
    const { marco, asignar } = cargar(false, 'https://ejemplo.com/', false)
    marco.__KYWAI_ORDEN_NATIVA__?.('https://actualizar-app.invalid/todo')
    expect(asignar).not.toHaveBeenCalled()
    expect(guion).not.toContain(clave)
  })
})
