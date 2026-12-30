// El núcleo de kywai (src/main) para Node: lo arranca la ventana de Tauri y también cada espacio de kywai Cloud
// (nube/docker/Dockerfile). `npm run build:nucleo` → out/nucleo/index.js.
import { execSync } from 'child_process'
import { createHash } from 'crypto'
import { builtinModules } from 'module'
import { readFileSync } from 'fs'
import { basename, isAbsolute, resolve } from 'path'
import { defineConfig, type Plugin } from 'vite'

/** Commit con el que se compila. */
function gitHead(): string {
  try {
    return execSync('git rev-parse HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  } catch {
    return ''
  }
}

/** La raíz del repo: este archivo vive en src/ para que llegue solo a la imagen de kywai Cloud (nube/scripts/construir.sh). */
const RAIZ = resolve(__dirname, '..', '..')

const nodeBuiltins = new Set([...builtinModules, ...builtinModules.map((m) => `node:${m}`)])

/** Fuera del paquete: los módulos de Node y los de node_modules (se cargan de allí al ejecutar). */
function externo(id: string): boolean {
  if (nodeBuiltins.has(id)) return true
  if (id.startsWith('.') || isAbsolute(id) || id.startsWith('@shared/') || id.startsWith('\0')) return false
  return true
}

/**
 * `import ruta from './x.png?asset'`: el archivo se copia junto al núcleo y el import da su
 * ruta absoluta al ejecutar (out/nucleo/assets/<hash>-<nombre>).
 */
function archivosAsset(): Plugin {
  return {
    name: 'kywai-asset',
    enforce: 'pre',
    async resolveId(id, importer) {
      if (!id.endsWith('?asset')) return null
      const r = await this.resolve(id.slice(0, -'?asset'.length), importer, { skipSelf: true })
      return r ? `\0asset:${r.id}` : null
    },
    load(id) {
      if (!id.startsWith('\0asset:')) return null
      const archivo = id.slice('\0asset:'.length)
      const nombre = `assets/${createHash('sha1').update(archivo).digest('hex').slice(0, 8)}-${basename(archivo)}`
      this.emitFile({ type: 'asset', fileName: nombre, source: readFileSync(archivo) })
      // Junto a out/nucleo/index.js (el archivo que arranca Node), esté el import en el chunk que esté.
      return `import { dirname, join } from 'node:path'\nexport default join(dirname(require.main?.filename ?? __filename), ${JSON.stringify(nombre)})`
    }
  }
}

export default defineConfig({
  root: RAIZ,
  plugins: [archivosAsset()],
  resolve: {
    alias: { '@shared': resolve(RAIZ, 'src/shared') }
  },
  define: { __BUILD_COMMIT__: JSON.stringify(gitHead()) },
  build: {
    ssr: true,
    // Sin esto vite no copia los archivos ?asset en un build para Node.
    ssrEmitAssets: true,
    target: 'node22',
    outDir: 'out/nucleo',
    emptyOutDir: process.env.KYWAI_NO_VACIAR !== '1', // el banco no lo vacía: node --watch lo está usando
    minify: false,
    sourcemap: false,
    rollupOptions: {
      input: {
        index: resolve(RAIZ, 'src/main/index.ts'),
        ...Object.fromEntries(['en', 'pt', 'fr', 'zh', 'hi'].map((id) => [`i18n-${id}`, resolve(RAIZ, `src/shared/i18n-${id}.ts`)]))
      },
      external: externo,
      output: { format: 'cjs', entryFileNames: '[name].js', chunkFileNames: 'chunks/[name]-[hash].js' }
    }
  },
  ssr: { noExternal: true, target: 'node' }
})
