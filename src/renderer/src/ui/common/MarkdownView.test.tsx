import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Artifact } from '@shared/types'

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
  vi.resetModules()
  vi.doUnmock('@/lib/api')
})

async function render(web: boolean, text: string, bridge: Record<string, unknown> | null = null): Promise<void> {
  vi.doMock('@/lib/api', () => ({ isWeb: web, isClient: !!bridge, clientBridge: () => bridge, api: null }))
  const { MarkdownView } = await import('./MarkdownView')
  await act(async () => {
    root.render(<MarkdownView text={text} />)
  })
}

const text = [
  '![Capturas](/Users/usuario/Proyecto/artifacts/mapas/hoja.png)',
  '![Relativa](artifacts/mapas/otra.png)',
  '![Externa](https://example.com/x.png)',
  '[Rutas absolutas](/Users/usuario/Proyecto/artifacts/mapas/rutas.md)',
  '[Web](https://example.com)'
].join('\n\n')

describe('imágenes y enlaces con rutas locales', () => {
  it('en la interfaz web las rutas del servidor se piden a su API', async () => {
    await render(true, text)
    const imgs = [...container.querySelectorAll('img')].map((i) => i.getAttribute('src'))
    expect(imgs[0]).toBe('/api/fs/read?path=%2FUsers%2Fusuario%2FProyecto%2Fartifacts%2Fmapas%2Fhoja.png')
    // Sin proyecto abierto, una relativa no se adivina.
    expect(imgs[1]).toBe('artifacts/mapas/otra.png')
    expect(imgs[2]).toBe('https://example.com/x.png')
    const links = [...container.querySelectorAll('a')].map((a) => a.getAttribute('href'))
    expect(links[0]).toBe('/api/fs/read?path=%2FUsers%2Fusuario%2FProyecto%2Fartifacts%2Fmapas%2Frutas.md')
    expect(links[1]).toBe('https://example.com')
  })

  it('en el cliente de escritorio, un enlace a un archivo del servidor se abre con la aplicación del equipo', async () => {
    const openRemotePath = vi.fn(async () => {})
    await render(true, '[Rutas](/Users/usuario/rutas.md)', { openRemotePath })
    const a = container.querySelector('a')!
    await act(async () => {
      a.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    })
    expect(openRemotePath).toHaveBeenCalledWith('/Users/usuario/rutas.md')
  })

  it('en la app de escritorio del servidor no se toca nada', async () => {
    await render(false, text)
    const imgs = [...container.querySelectorAll('img')].map((i) => i.getAttribute('src'))
    expect(imgs[0]).toBe('/Users/usuario/Proyecto/artifacts/mapas/hoja.png')
    expect(container.querySelector('a')!.getAttribute('href')).toBe('/Users/usuario/Proyecto/artifacts/mapas/rutas.md')
  })
})

describe('MarkdownView: botón de copiar en los bloques de código', () => {
  it('cada bloque lleva su botón y copia el texto tal cual, sin el salto final', async () => {
    const writeText = vi.fn(async () => {})
    vi.stubGlobal('isSecureContext', true)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    await render(false, 'Entra:\n\n```bash\napt update && apt install -y samba\nuseradd -M esposa\n```\n\nY luego `ls`.')
    const buttons = container.querySelectorAll('button')
    expect(buttons).toHaveLength(1)
    await act(async () => {
      buttons[0].click()
    })
    expect(writeText).toHaveBeenCalledWith('apt update && apt install -y samba\nuseradd -M esposa')
    expect(buttons[0].textContent).toBe('Copiado')
  })
})

describe('JSON suelto en una frase', () => {
  it('sale en su tarjeta con botón de copiar, dentro del mismo punto y con los * intactos', async () => {
    await render(false, '1. Abre IAM.\n2. Pega esto: { "Effect": "Deny", "Action": "*", "Resource": "*" }\n3. Pulsa Next.')
    const items = container.querySelectorAll('ol > li')
    expect(items).toHaveLength(3)
    const pre = items[1].querySelector('pre')
    expect(pre).not.toBeNull()
    expect(JSON.parse(pre!.textContent ?? '')).toEqual({ Effect: 'Deny', Action: '*', Resource: '*' })
    expect(items[1].querySelector('button')).not.toBeNull()
    expect(container.querySelector('em')).toBeNull()
  })
})

describe('el resultado al que se refiere un nombre de archivo', () => {
  it('encaja por nombre, por ruta o por el final de la ruta; si hay varios, el primero', async () => {
    const { artifactNamed } = await import('./MarkdownView')
    const a = (id: string, name: string, relPath: string) => ({ id, name, relPath }) as unknown as Artifact
    const all = { 1: a('1', 'Informe', 'artifacts/uno/informe.md'), 2: a('2', 'informe.md', 'artifacts/dos/informe.md') }
    expect(artifactNamed(all, 'Informe')?.id).toBe('1')
    expect(artifactNamed(all, 'informe.md')?.id).toBe('1')
    expect(artifactNamed(all, 'dos/informe.md')?.id).toBe('2')
    expect(artifactNamed(all, 'artifacts/dos/informe.md')?.id).toBe('2')
    expect(artifactNamed(all, 'forme.md')).toBeUndefined()
    // Al cambiar la lista (el almacén la sustituye por otra), el índice es nuevo.
    expect(artifactNamed({ ...all, 3: a('3', 'nuevo.md', 'nuevo.md') }, 'nuevo.md')?.id).toBe('3')
  })
})
