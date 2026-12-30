// @vitest-environment node
import { readFileSync, readdirSync } from 'node:fs'
import { builtinModules } from 'node:module'
import { join, resolve } from 'node:path'
import { expect, it } from 'vitest'

const root = resolve(__dirname, '../..')

/** Los paquetes que un archivo carga al ejecutarse (no los `import type`, que desaparecen al compilar). */
function packagesOf(source: string): string[] {
  const found = [
    ...source.matchAll(/^(?:import|export)\s+(?!type\b)[^'"]*?from\s+'([^']+)'/gm),
    ...source.matchAll(/^import\s+'([^']+)'/gm),
    ...source.matchAll(/(?<!typeof )(?<![.\w])(?:import|require|require\.resolve)\('([^']+)'\)(?!\.[A-Z])/g)
  ].map((m) => m[1])
  return found
    .filter((id) => !/^(\.|@shared\/|node:)/.test(id) && !builtinModules.includes(id.split('/')[0]))
    .map((id) => id.split('/').slice(0, id.startsWith('@') ? 2 : 1).join('/'))
}

// El núcleo de la app y el de kywai Cloud no llevan dentro las librerías: las cargan de node_modules, donde solo están las
// de «dependencies» (npm ci --omit=dev). Con linkedom y defuddle en «devDependencies», «leer página» no funcionaba en la
// app instalada aunque aquí las pruebas pasaran (27 dic 2026).
it('todo lo que carga el motor está en «dependencies»', () => {
  const { dependencies } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { dependencies: Record<string, string> }
  const missing = new Map<string, string>()
  for (const file of readdirSync(join(root, 'src/main'), { recursive: true, encoding: 'utf8' })) {
    if (!file.endsWith('.ts') || file.endsWith('.test.ts')) continue
    for (const p of packagesOf(readFileSync(join(root, 'src/main', file), 'utf8'))) if (!dependencies[p]) missing.set(p, file)
  }
  expect([...missing]).toEqual([])
})
