// La interfaz (src/renderer) para la ventana de Tauri, el navegador y los demás dispositivos (npm run build:interfaz →
// out/renderer).
import { resolve } from 'path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Este archivo vive en src/ para que llegue solo a la imagen de kywai Cloud (nube/scripts/construir.sh).
const RAIZ = resolve(__dirname, '..', '..')

export default defineConfig({
  root: resolve(RAIZ, 'src/renderer'),
  base: './',
  resolve: { alias: { '@shared': resolve(RAIZ, 'src/shared'), '@': resolve(RAIZ, 'src/renderer/src') } },
  plugins: [react()],
  // El WebAssembly del limpiador de ruido de las llamadas (lib/micClean.ts) va dentro del paquete de la interfaz.
  assetsInclude: ['**/*.wasm'],
  build: {
    outDir: resolve(RAIZ, 'out/renderer'),
    emptyOutDir: true,
    minify: 'esbuild',
    rollupOptions: { input: resolve(RAIZ, 'src/renderer/index.html') }
  }
})
