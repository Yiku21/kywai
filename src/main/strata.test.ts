import { describe, expect, it } from 'vitest'
import { strataBin, strataInstallCommand } from './strata'

describe('Strata', () => {
  it('se instala con su instalador oficial y se enciende sin pantallas, solo si no responde ya', () => {
    const win = strataInstallCommand('win32')
    expect(win).toContain('https://github.com/Niko1221/Strata/releases/latest/download/install.ps1')
    expect(win).toContain('launch --family qwen --model q2_0 --yes --no-tui')
    expect(win).toContain('http://127.0.0.1:8080/v1/models')
    // Va dentro de "…" en PowerShell: sin comillas dobles dentro.
    expect(win.slice(win.indexOf('"') + 1, -1)).not.toContain('"')
    const nix = strataInstallCommand('linux')
    expect(nix).toContain('/install.sh')
    expect(nix).toMatch(/^if ! curl -fsS --max-time 2 http:\/\/127\.0\.0\.1:8080\/v1\/models/)
    expect(nix).toContain('launch --family qwen --model q2_0 --yes --no-tui')
  })

  it('busca el programa donde lo deja su instalador', () => {
    expect(strataBin('win32', { LOCALAPPDATA: 'C:\\L' }, 'C:\\U')).toContain('Strata')
    expect(strataBin('win32', { LOCALAPPDATA: 'C:\\L' }, 'C:\\U')).toMatch(/strata\.cmd$/)
    expect(strataBin('linux', {}, '/home/a')).toBe('/home/a/.local/bin/strata')
  })
})
