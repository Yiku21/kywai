import { mkdtempSync, readFileSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { bindHost, cerrarConSenal, isHeadless, puertoPedido, writeAccessFile } from './headless'

describe('modo sin pantalla', () => {
  it('se activa con la variable o con el argumento', () => {
    expect(isHeadless({}, ['kywai'])).toBe(false)
    expect(isHeadless({ KYWAI_HEADLESS: '1' }, [])).toBe(true)
    expect(isHeadless({ KYWAI_HEADLESS: 'TRUE' }, [])).toBe(true)
    expect(isHeadless({ KYWAI_HEADLESS: '0' }, [])).toBe(false)
    expect(isHeadless({}, ['kywai', '--headless'])).toBe(true)
  })

  it('la señal de parar cierra guardando, y una sola vez', () => {
    const oidas = new Map<string, () => void>()
    let cierres = 0
    cerrarConSenal(() => cierres++, { once: (senal, fn) => oidas.set(senal, fn) })
    oidas.get('SIGTERM')!()
    oidas.get('SIGINT')!()
    expect(cierres).toBe(1)
  })

  it('solo acepta una IPv4 como dirección extra', () => {
    expect(bindHost({})).toBeNull()
    expect(bindHost({ KYWAI_BIND: '0.0.0.0' })).toBe('0.0.0.0')
    expect(bindHost({ KYWAI_BIND: ' 172.17.0.2 ' })).toBe('172.17.0.2')
    expect(bindHost({ KYWAI_BIND: 'localhost' })).toBeNull()
    expect(bindHost({ KYWAI_BIND: '::' })).toBeNull()
  })

  it('guarda el código en un archivo que solo lee su dueño', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'kywai-headless-')), 'sub', 'acceso.txt')
    writeAccessFile(file, 'abcdefghijklmnop1234')
    expect(readFileSync(file, 'utf8')).toBe('abcdefghijklmnop1234\n')
    if (process.platform !== 'win32') expect(statSync(file).mode & 0o777).toBe(0o600)
  })

  it('usa el puerto que pide Tauri solo si es válido', () => {
    expect(puertoPedido({ KYWAI_PUERTO: '51234' })).toBe(51234)
    expect(puertoPedido({ KYWAI_PUERTO: ' 8787 ' })).toBe(8787)
    expect(puertoPedido({})).toBeNull()
    expect(puertoPedido({ KYWAI_PUERTO: '0' })).toBeNull()
    expect(puertoPedido({ KYWAI_PUERTO: '70000' })).toBeNull()
    expect(puertoPedido({ KYWAI_PUERTO: 'abc' })).toBeNull()
  })
})
