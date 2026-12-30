import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { app, carpetaDatosSistema, comoAbrir, externaPermitida, powerSaveBlocker } from './sistema'
import { esErrorNoDisponible, noDisponible } from './noDisponible'

describe('sistema', () => {
  it('las carpetas de datos son las de siempre en cada sistema', () => {
    expect(carpetaDatosSistema('win32', { APPDATA: 'C:\\Users\\y\\AppData\\Roaming' }, 'C:\\Users\\y')).toBe('C:\\Users\\y\\AppData\\Roaming')
    expect(carpetaDatosSistema('darwin', {}, '/Users/y')).toBe(join('/Users/y', 'Library', 'Application Support'))
    expect(carpetaDatosSistema('linux', {}, '/home/y')).toBe(join('/home/y', '.config'))
    expect(carpetaDatosSistema('linux', { XDG_CONFIG_HOME: '/x' }, '/home/y')).toBe('/x')
  })

  it('app: rutas cambiables, versión del package.json', () => {
    app.setPath('userData', '/tmp/kywai-prueba')
    expect(app.getPath('userData')).toBe('/tmp/kywai-prueba')
    expect(app.getPath('logs')).toBe(join('/tmp/kywai-prueba', 'logs'))
    expect(app.getVersion()).toMatch(/^\d+\.\d+\.\d+/)
    expect(() => app.getPath('nada')).toThrow('No disponible en esta versión de kywai')
  })

  it('no dormir: se enciende y se apaga', () => {
    const id = powerSaveBlocker.start('prevent-app-suspension')
    powerSaveBlocker.stop(id)
    expect(powerSaveBlocker.isStarted(id)).toBe(false)
  })

  it('esErrorNoDisponible reconoce los errores de lo que no está disponible (y lo demás no)', () => {
    expect(esErrorNoDisponible(noDisponible('BrowserWindow'))).toBe(true)
    expect(esErrorNoDisponible(new Error('No disponible en esta versión de kywai: session.defaultSession.cookies.get'))).toBe(true)
    expect(esErrorNoDisponible(new Error('Solo se pueden abrir direcciones http o https'))).toBe(false)
    expect(esErrorNoDisponible('no es un error')).toBe(false)
    expect(esErrorNoDisponible(undefined)).toBe(false)
  })

  it('openExternal solo abre direcciones web y de correo', () => {
    expect(externaPermitida('https://kywai.app')).toBe(true)
    expect(externaPermitida('mailto:a@b.c')).toBe(true)
    expect(externaPermitida('file:///C:/Windows/System32/calc.exe')).toBe(false)
    expect(externaPermitida('calc.exe')).toBe(false)
  })
})

describe('sistema: órdenes', () => {
  it('sin suspender: la orden de cada sistema', async () => {
    const { ordenDespierto } = await import('./sistema')
    const win = ordenDespierto('win32')!
    expect(win[0]).toBe('powershell.exe')
    expect(win[1].join(' ')).toContain('[DllImport("kernel32.dll")]')
    expect(win[1].join(' ')).toContain('SetThreadExecutionState([uint32]2147483649)')
    expect(ordenDespierto('darwin', 42)).toEqual(['caffeinate', ['-i', '-w', '42']])
    expect(ordenDespierto('linux')![0]).toBe('systemd-inhibit')
  })

  it('papelera: rutas con comillas no rompen la orden', async () => {
    const { ordenPapelera } = await import('./sistema')
    const win = ordenPapelera("C:\\Users\\y\\it's.txt", 'win32')!
    expect(win[1].join(' ')).toContain("'C:\\Users\\y\\it''s.txt'")
    expect(ordenPapelera('/a/"b"', 'darwin')).toEqual(['osascript', ['-e', 'tell application "Finder" to delete POSIX file "/a/\\"b\\""']])
    expect(ordenPapelera('/a/b', 'linux')).toEqual(['gio', ['trash', '--', '/a/b']])
  })
})

describe('sistema: abrir con el sistema', () => {
  it('en Windows abre las webs con rundll32 (explorer.exe abre Documentos si la dirección lleva «?»)', () => {
    const web = 'https://kywai.app/conectar?c=MZ7C-N2SM'
    expect(comoAbrir(web, 'win32')).toEqual(['rundll32.exe', ['url.dll,FileProtocolHandler', web]])
    expect(comoAbrir('C:\\Users\\yo\\Documents', 'win32')).toEqual(['explorer.exe', ['C:\\Users\\yo\\Documents']])
    expect(comoAbrir(web, 'darwin')).toEqual(['open', [web]])
    expect(comoAbrir(web, 'linux')).toEqual(['xdg-open', [web]])
  })
})

describe('avisos del sistema', () => {
  it('el título y el texto van como argumentos o variables, nunca dentro del código', async () => {
    const { ordenAviso } = await import('./sistema')
    const raro = `"; rm -rf ~ '$(x)`
    const mac = ordenAviso('kywai', raro, 'darwin')!
    expect(mac.cmd).toBe('osascript')
    expect(mac.args.slice(-2)).toEqual(['kywai', raro])
    expect(mac.args[3]).not.toContain(raro)
    const win = ordenAviso('kywai', raro, 'win32')!
    expect(win.env).toEqual({ KYWAI_AVISO_TITULO: 'kywai', KYWAI_AVISO_TEXTO: raro })
    expect(win.args.join(' ')).not.toContain(raro)
    expect(ordenAviso('kywai', raro, 'linux')).toEqual({ cmd: 'notify-send', args: ['--app-name=kywai', '--', 'kywai', raro] })
    expect(ordenAviso('a', 'b', 'aix')).toBeNull()
  })
})

describe('sistema: cerrar y volver a abrir', () => {
  it('cerrar sale con 0 y «Reiniciar» con 75, después de avisar para que se guarde todo', () => {
    const antes = process.exitCode
    const salir = vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never)
    const guardar = vi.fn()
    app.once('before-quit', guardar)
    try {
      process.exitCode = undefined
      app.quit()
      expect(salir).toHaveBeenLastCalledWith(0)
      expect(guardar).toHaveBeenCalledTimes(1)
      app.relaunch()
      app.quit()
      expect(salir).toHaveBeenLastCalledWith(75)
    } finally {
      process.exitCode = antes
      salir.mockRestore()
    }
  })
})
