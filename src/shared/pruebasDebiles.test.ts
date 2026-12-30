import { describe, expect, it } from 'vitest'
import { patchFiles, weakenedTests } from './pruebasDebiles'

const mod = (path: string, body: string): string => `diff --git a/${path} b/${path}\nindex 1..2 100644\n--- a/${path}\n+++ b/${path}\n@@ -1,3 +1,3 @@\n${body}\n`
const del = (path: string): string => `diff --git a/${path} b/${path}\ndeleted file mode 100644\n--- a/${path}\n+++ /dev/null\n@@ -1 +0,0 @@\n-x\n`
const add = (path: string): string => `diff --git a/${path} b/${path}\nnew file mode 100644\n--- /dev/null\n+++ b/${path}\n@@ -0,0 +1 @@\n+it.skip('x')\n`
const weak = (...p: string[]): string[] => weakenedTests(patchFiles(p.join('')))

describe('weakenedTests', () => {
  it('pilla lo borrado, lo apagado y lo aflojado', () => {
    expect(weak(del('src/a.test.ts'))).toEqual(['borró el archivo de pruebas src/a.test.ts'])
    expect(weak(mod('src/a.test.ts', "-it('x', f)\n+it.skip('x', f)"))).toEqual(['desactivó pruebas en src/a.test.ts'])
    expect(weak(mod('src/a.test.ts', '-expect(s).toBe(3)\n+expect(s).toBeTruthy()'))[0]).toContain('casi siempre pasan')
    expect(weak(mod('package.json', '-    "test": "vitest run",\n+    "test": "echo ok",'))[0]).toContain('cambió la orden')
    expect(weak(mod('.github/workflows/ci.yml', '+        continue-on-error: true'))[0]).toContain('pase aunque falle')
  })
  it('no protesta por el trabajo normal', () => {
    expect(weak(del('src/a.ts'))).toEqual([])
    expect(weak(del('src/a.test.ts'), add('src/nuevo/a.test.ts'))).toEqual([])
    expect(weak(mod('src/a.test.ts', '-expect(s).toBe(3)\n+expect(s).toBe(4)'))).toEqual([])
    expect(weak(mod('src/a.test.ts', "-it.skip('x', f)\n+it('x', f)"))).toEqual([])
    // Solo cambia la coma del final al añadir otra orden debajo.
    expect(weak(mod('package.json', '-    "test": "vitest run"\n+    "test": "vitest run",\n+    "dev": "vite"'))).toEqual([])
    expect(weak(del('tests/datos.json'))).toEqual([])
  })
})
