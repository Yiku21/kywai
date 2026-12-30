// kywai Colab en la web: el lienzo de las pizarras empaquetado aparte de la app (sin motor, 3D ni agentes).
//   npm run colab:web         arranca la vista previa (http://localhost:5198, con el portal en otra dirección: ver scripts/colab-web.mjs)
//   npm run colab:web:build   deja el paquete en dist-colab/ (lo copia scripts/colab-web.mjs a la carpeta estática del portal)
// Las únicas piezas de la app que se sustituyen son la «api» (aquí habla con el portal con la sesión de Mi cuenta), el
// almacén y la voz en directo (src/renderer/src/colabWeb/): el lienzo y la lista de pizarras son los de siempre.
import { resolve } from 'path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const here = __dirname
const colab = resolve(here, 'src/renderer/src/colabWeb')

export default defineConfig({
  root: resolve(here, 'src/renderer'),
  base: '/static/colab/',
  publicDir: resolve(here, 'src/renderer/colab-public'),
  resolve: {
    alias: [
      { find: '@shared', replacement: resolve(here, 'src/shared') },
      { find: /^@\/lib\/api$/, replacement: resolve(colab, 'api.ts') },
      { find: /^@\/store\/cowork$/, replacement: resolve(colab, 'store.ts') },
      { find: /^@\/lib\/liveVoice$/, replacement: resolve(colab, 'liveVoice.ts') },
      { find: '@', replacement: resolve(here, 'src/renderer/src') }
    ]
  },
  plugins: [react()],
  build: {
    outDir: resolve(here, 'dist-colab'),
    emptyOutDir: true,
    // Nombres fijos (sin huella): el despliegue del portal copia una lista fija de archivos (scripts/desplegar-cuenta.py),
    // y la prueba test_every_runtime_file_of_the_portal_is_deployed avisa si sale uno que no está en la lista.
    rollupOptions: {
      input: resolve(here, 'src/renderer/colab.html'),
      output: { entryFileNames: 'assets/[name].js', chunkFileNames: 'assets/[name].js', assetFileNames: 'assets/[name][extname]' }
    }
  },
  server: { port: 5198, strictPort: true }
})
