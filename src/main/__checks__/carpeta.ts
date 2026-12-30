// Las comprobaciones sueltas (esbuild) usan una carpeta temporal como si fuera la de kywai y la de sus datos.
import { app } from '../sistema'

export function usarCarpeta(dir: string): void {
  process.env.KYWAI_REPO = dir
  for (const n of ['userData', 'appData', 'documents', 'downloads']) app.setPath(n, dir)
}

if (process.env.AICW_CHECK_ROOT) usarCarpeta(process.env.AICW_CHECK_ROOT)
