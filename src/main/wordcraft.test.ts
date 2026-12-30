import { describe, expect, it } from 'vitest'
import { WORDCRAFT_VERSION, wordcraftCli, wordcraftDir, wordcraftInstallCommand, wordcraftServer } from './wordcraft'

describe('WordCraft de serie', () => {
  it('se guarda en una carpeta por versión, sin administrador', () => {
    expect(wordcraftDir('linux', {}, '/home/yo')).toBe(`/home/yo/.local/share/kywai/wordcraft/${WORDCRAFT_VERSION}`)
    expect(wordcraftDir('win32', { LOCALAPPDATA: 'C:\\Users\\yo\\AppData\\Local' }, 'C:\\Users\\yo')).toContain(`kywai-wordcraft`)
  })

  it('baja el programa oficial de su versión en cada sistema', () => {
    const mac = wordcraftInstallCommand('darwin', 'arm64', '/u/w')!
    expect(mac).toContain(`/v${WORDCRAFT_VERSION}/wordcraft-cli-${WORDCRAFT_VERSION}-macos-universal.zip`)
    expect(mac).toContain("'/u/w/wordcraft-cli' --version")
    const linux = wordcraftInstallCommand('linux', 'x64', '/u/w')!
    expect(linux).toContain(`wordcraft-${WORDCRAFT_VERSION}-linux-x86_64.tar.gz`)
    expect(linux).toContain(`wordcraft-${WORDCRAFT_VERSION}-linux-x86_64/bin/wordcraft-cli`)
    expect(wordcraftInstallCommand('linux', 'arm64', '/u/w')).toContain('linux-aarch64')
    const win = wordcraftInstallCommand('win32', 'x64', 'C:\\w')!
    expect(win).toContain(`wordcraft-${WORDCRAFT_VERSION}-windows-x64-portable.zip`)
    expect(win.startsWith('powershell ')).toBe(true)
    expect(wordcraftInstallCommand('win32', 'ia32', 'C:\\w')).toBeNull()
    expect(wordcraftInstallCommand('freebsd', 'x64', '/u/w')).toBeNull()
  })

  it('en cada tarea solo lee y escribe dentro de su carpeta', () => {
    const s = wordcraftServer('/proyectos/informe', '/bin/wordcraft-cli')!
    expect(s.id).toBe('wordcraft')
    expect(s.args).toEqual(['mcp', '--automation-read-root', '/proyectos/informe', '--automation-write-root', '/proyectos/informe', '--author', 'kywai'])
    expect(wordcraftServer('/proyectos/informe', null)).toBeNull()
  })

  it('en la nube usa el de la imagen', () => {
    expect(wordcraftCli('linux', (f) => f === '/usr/local/bin/wordcraft-cli')).toBe('/usr/local/bin/wordcraft-cli')
    expect(wordcraftCli('linux', () => false)).toBeNull()
  })
})
