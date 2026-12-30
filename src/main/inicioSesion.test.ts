import { describe, expect, it } from 'vitest'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ETIQUETA_MAC, exeDeKywai, ordenWindows, plistMac, ponerAbrirAlIniciar } from './inicioSesion'

describe('abrir kywai 2.0 al iniciar sesión (sin Electron)', () => {
  it('usa el ejecutable de Tauri que llega en KYWAI_EXE, solo si existe', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kywai-exe-'))
    const exe = join(dir, 'kywai')
    writeFileSync(exe, '')
    expect(exeDeKywai({ KYWAI_EXE: exe })).toBe(exe)
    expect(exeDeKywai({ KYWAI_EXE: join(dir, 'no-esta') })).toBeNull()
    expect(exeDeKywai({})).toBeNull()
  })

  it('Windows: la clave Run del usuario con la ruta entre comillas', () => {
    expect(ordenWindows('poner', 'C:\\Program Files\\kywai\\kywai.exe')).toEqual([
      'add', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run', '/v', 'kywai', '/t', 'REG_SZ', '/d', '"C:\\Program Files\\kywai\\kywai.exe"', '/f'
    ])
    expect(ordenWindows('quitar')[0]).toBe('delete')
  })

  it('macOS: un LaunchAgent que abre la app y escapa la ruta', () => {
    const p = plistMac('/Applications/kywai & co.app/Contents/MacOS/kywai')
    expect(p).toContain(`<string>${ETIQUETA_MAC}</string>`)
    expect(p).toContain('<string>/Applications/kywai &amp; co.app/Contents/MacOS/kywai</string>')
    expect(p).toContain('<key>RunAtLoad</key>')
  })

  it('sin la app no se puede encender (nunca abre el Node del núcleo)', () => {
    expect(() => ponerAbrirAlIniciar(true, 'linux', null)).toThrow()
  })
})
