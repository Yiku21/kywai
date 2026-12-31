import { t } from '@/lib/i18n'

/** Cómo se enseña un archivo citado. Las páginas de un documento (main/aFondo/leerDocumento.ts), por su número; lo demás, por su ruta. */
export function nombreDe(ruta: string): string {
  const m = /^(pagina|paginas|parte)-0*(\d+)(?:-0*(\d+))?(?:-\d+)?\.md$/.exec(ruta)
  if (!m) return ruta
  if (m[1] === 'parte') return t('Parte {n}', { n: m[2] })
  return m[1] === 'paginas' && m[3] ? t('Páginas {a} a {b}', { a: m[2], b: m[3] }) : t('Página {n}', { n: m[2] })
}
