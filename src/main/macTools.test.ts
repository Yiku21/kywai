import { execFileSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import { macLmStudioInstall, macNodeBin, macNodeInstall, macOllamaInstall, macPythonInstall } from './macTools'

const all = { macNodeInstall, macPythonInstall, macOllamaInstall, macLmStudioInstall }

// Las que corren bash (la orden entera, o «bash -n» para ver que se lee bien) solo valen en Mac o Linux: en Windows
// no hay /bin/sh, y el «bash» que haya puede ser el de WSL, que no ve estas carpetas.
const enUnix = it.skipIf(process.platform === 'win32')

describe('programas del Mac sin Homebrew', () => {
  enUnix.each(Object.entries(all))('%s es una orden de shell válida', (_name, fn) => {
    expect(() => execFileSync('bash', ['-n', '-c', fn()])).not.toThrow()
    expect(fn()).not.toMatch(/\bbrew\b|sudo/)
  })

  it('baja Node.js de nodejs.org para el procesador del Mac y comprueba su SHA-256', () => {
    const cmd = macNodeInstall()
    expect(cmd).toContain('https://nodejs.org/dist/latest-v$L.x')
    expect(cmd).toContain('-darwin-$A.tar.gz')
    expect(cmd).toContain('shasum -a 256')
    expect(macNodeBin('/Users/x')).toBe('/Users/x/.local/share/kywai/node/bin')
  })

  it('LM Studio no se instala en un Mac Intel', () => {
    expect(macLmStudioInstall()).toMatch(/\[ "\$A" = arm64 \] \|\| \{ echo "LM Studio solo funciona/)
  })
})
