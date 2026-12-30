import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  assetsInclude: ['**/*.wasm'],
  resolve: {
    alias: { '@shared': resolve(__dirname, 'src/shared'), '@': resolve(__dirname, 'src/renderer/src') }
  },
  test: {
    environment: 'jsdom',
    environmentOptions: { jsdom: { url: 'http://localhost/' } },
    include: ['src/**/*.test.{ts,tsx}'],
    // El Mac mini corre varios PR a la vez: con 5 s (lo de serie) fallaban pruebas distintas en cada pasada.
    testTimeout: 30_000,
    hookTimeout: 30_000,
    // Todos los idiomas, como en el motor (la interfaz de verdad solo carga el suyo: lib/langPack.ts).
    // Y sin las claves de quien corre las pruebas (vitest.setup-env.ts).
    setupFiles: ['vitest.setup-env.ts', 'src/shared/i18nAll.ts']
  }
})
