import type { PatchNote } from '@shared/patchNotes'

/**
 * De qué va una nota de «Novedades», para ponerle un icono que la distinga cuando no tiene dibujo propio
 * (PatchNote.dibujo). Se mira su id y su título en español, que siempre están; gana la primera regla que encaja.
 */
export const TEMAS = [
  ['seguridad', /segur|clave|permis|contrase|privad|sesi[oó]n/],
  ['voz', /\bvoz|voces|dict|micr[oó]fono|ruido|habla|llamada|manos.libres/],
  ['pocket', /pocket|\bnia\b|placa|reloj/],
  ['movil', /[oó]rbita|m[oó]vil|android|iphone/],
  ['calendario', /calendario|recordatorio|agenda/],
  ['rutinas', /rutina|cada ma[nñ]ana|resumen del d[ií]a/],
  ['memoria', /memoria|recuerd|releer|olvid/],
  ['codigo', /c[oó]digo|github|repositorio|terminal|programa/],
  ['web', /\bweb\b|internet|navegador|investig/],
  ['archivos', /archivo|documento|pdf|carpeta/],
  ['nube', /nube|cloud|sincroniz/],
  ['rapidez', /r[aá]pid|veloc|antes|al momento|tarda/],
  ['coste', /cuota|cr[eé]dito|gasto|coste|precio/],
  ['apps', /conector|conectar|apps?\b|extensi|complemento/],
  ['ver', /\bves\b|\bver\b|pantalla|efecto|aspecto|color/],
  ['modelos', /modelo/],
  ['equipo', /agente|equipo|hermes|claude|codex|relev/],
  ['chat', /chat|mensaje|hilo|conversaci/]
] as const satisfies ReadonlyArray<readonly [string, RegExp]>

export type TemaNota = (typeof TEMAS)[number][0] | 'otro'

export function temaDe(nota: Pick<PatchNote, 'id' | 'titulo'>): TemaNota {
  const texto = `${nota.id.replace(/^\d{4}-\d{2}-\d{2}-/, '').replaceAll('-', ' ')} ${nota.titulo.es}`.toLowerCase()
  return TEMAS.find(([, re]) => re.test(texto))?.[0] ?? 'otro'
}
