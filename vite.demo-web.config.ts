// El modo Demo de kywai para la web (kywai.app/demo): la interfaz de siempre, sin motor. Lo compila «Publicar web» del
// escaparate en cada publicación, así la demo de la web es siempre la app que se descarga.
//   npx vite build --config vite.demo-web.config.ts      deja el paquete en dist-demo/
// Solo cambia la entrada (src/renderer/src/demoWeb/entrada.ts). No se publican mapas de código.
import { resolve } from 'path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const here = __dirname

export default defineConfig({
  root: resolve(here, 'src/renderer'),
  base: './',
  publicDir: false,
  resolve: {
    alias: { '@shared': resolve(here, 'src/shared'), '@': resolve(here, 'src/renderer/src') }
  },
  define: { 'import.meta.env.VITE_DEMO_WEB': 'true' },
  plugins: [
    react(),
    {
      name: 'entrada-demo-web',
      transformIndexHtml: {
        order: 'pre',
        handler: (html) =>
          html
            .replace('/src/main.tsx', '/src/demoWeb/entrada.ts')
            .replace('<title>kywai</title>', '<title>kywai · Demo</title>\n    <meta name="robots" content="noindex" />')
      }
    }
  ],
  assetsInclude: ['**/*.wasm'],
  build: { outDir: resolve(here, 'dist-demo'), emptyOutDir: true, sourcemap: false }
})
