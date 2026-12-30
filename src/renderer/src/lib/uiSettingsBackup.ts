// Copia de los ajustes de la interfaz en el espacio (kywai Cloud y acceso web), para que actualizar o perder el
// almacén de la página no deje a nadie sin sus ajustes (idioma, tema, color, sonido, cristal…).
//
// - Al abrir, ANTES de que cargue nada: si al almacén de la página le faltan ajustes que el espacio tiene guardados,
//   se rellenan (lo que ya hay no se pisa).
// - Después se mira el almacén cada segundo y cada cambio se manda al espacio.
// En la app de escritorio con su motor propio (sin web) no hace nada: ahí la copia va a disco (preload/uiSettings.ts).
import { diffUiSettings, pickBackupSettings, settingsToRestore, type UiSettings, type UiSettingsPatch } from '@shared/uiSettings'

const WATCH_MS = 1000
/** Si el espacio no responde (se está actualizando), la página abre igual con lo que tiene. */
const RESTORE_TIMEOUT_MS = 4000

interface Backup {
  storage: Pick<Storage, 'length' | 'key' | 'getItem' | 'setItem'>
  load: () => Promise<UiSettings | null>
  save: (patch: UiSettingsPatch) => Promise<unknown>
}

function readLocal(storage: Backup['storage']): UiSettings {
  const entries: [string, string | null][] = []
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i)
    if (k != null) entries.push([k, storage.getItem(k)])
  }
  return pickBackupSettings(entries)
}

async function callEngine(method: string, args: unknown[], timeoutMs: number): Promise<unknown> {
  const res = await fetch(`/api/call/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify({ args }),
    signal: AbortSignal.timeout(timeoutMs)
  })
  if (!res.ok) throw new Error(`Error ${res.status}`)
  return ((await res.json()) as { result?: unknown }).result
}

/** Rellena el almacén con lo que falte de la copia. Devuelve cuántos ajustes recuperó. Nunca falla. */
export async function restoreMissing(b: Pick<Backup, 'storage' | 'load'>): Promise<number> {
  try {
    const backup = await b.load()
    if (!backup) return 0
    const missing = settingsToRestore(readLocal(b.storage), backup)
    let n = 0
    for (const [k, v] of Object.entries(missing)) {
      try {
        b.storage.setItem(k, v)
        n++
      } catch {
        /* almacén lleno: sigue con lo demás */
      }
    }
    return n
  } catch {
    return 0
  }
}

/** Vigila el almacén y manda cada cambio a la copia. `last` es lo que ya está en ella. Devuelve cómo pararlo. */
export function watchAndSave(b: Pick<Backup, 'storage' | 'save'>, last: UiSettings, every = WATCH_MS): () => void {
  let known = last
  let sending = false
  const tick = (): void => {
    if (sending) return
    let now: UiSettings
    try {
      now = readLocal(b.storage)
    } catch {
      return
    }
    const patch = diffUiSettings(known, now)
    if (!Object.keys(patch).length) return
    sending = true
    b.save(patch).then(
      () => {
        known = now
        sending = false
      },
      () => {
        sending = false // se vuelve a intentar en la próxima vuelta
      }
    )
  }
  const id = setInterval(tick, every)
  return () => clearInterval(id)
}

/** Solo en la interfaz que se abre desde el espacio (navegador o cliente de escritorio). Se llama antes de arrancar la app. */
export async function startUiSettingsBackup(): Promise<void> {
  const w = window as unknown as { cowork?: unknown; __COWORK_WEB__?: boolean }
  if (w.cowork || w.__COWORK_WEB__ !== true) return
  let storage: Storage
  try {
    storage = window.localStorage
    storage.length // eslint-disable-line @typescript-eslint/no-unused-expressions
  } catch {
    return // sin almacén (modo privado estricto): nada que copiar
  }
  let engine: UiSettings | null = null
  const load = async (): Promise<UiSettings | null> => {
    const r = await callEngine('getUiSettings', [], RESTORE_TIMEOUT_MS)
    engine = r && typeof r === 'object' && !Array.isArray(r) ? (r as UiSettings) : {}
    return engine
  }
  await restoreMissing({ storage, load })
  // Lo que el espacio ya tiene no hace falta mandarlo otra vez; lo que solo estaba aquí (la primera vez, todo) sí.
  const known = engine ? pickBackupSettings(Object.entries(engine)) : null
  if (!known) return // el espacio no respondió: se reintenta en la próxima apertura
  watchAndSave({ storage, save: (patch) => callEngine('saveUiSettings', [patch], 8000) }, known)
}
