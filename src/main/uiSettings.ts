// Copia en disco de los ajustes de la interfaz de este dispositivo (ver shared/uiSettings.ts). Vive en la carpeta de
// datos (ajustes-interfaz.json), que no se toca al actualizar ni al reiniciar. La interfaz la
// lee al abrir (uiSettingsCopy) y le manda cada cambio.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { applyUiSettingsPatch, pickUiSettings, type UiSettings } from '@shared/uiSettings'

/** Espera tras un cambio antes de escribir (varios cambios seguidos, una sola escritura). */
const SAVE_DELAY_MS = 400

export class UiSettingsFile {
  private settings: UiSettings = {}
  private timer: NodeJS.Timeout | null = null
  private dirty = false

  constructor(private readonly file: string) {
    try {
      if (existsSync(file)) {
        const raw = JSON.parse(readFileSync(file, 'utf8')) as { settings?: Record<string, string | null> }
        this.settings = pickUiSettings(Object.entries(raw?.settings ?? {}))
      }
    } catch (e) {
      console.warn('[cowork] no se pudieron leer los ajustes de la interfaz', e)
    }
  }

  get(): UiSettings {
    return { ...this.settings }
  }

  /** Cambios llegados de una ventana; se escriben al poco. */
  patch(patch: unknown): void {
    if (!applyUiSettingsPatch(this.settings, patch)) return
    this.dirty = true
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(() => this.flush(), SAVE_DELAY_MS)
    this.timer.unref?.()
  }

  /** Escribe ya lo pendiente (al cerrar la app). Primero a un archivo aparte y luego lo cambia: nunca queda a medias. */
  flush(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    if (!this.dirty) return
    this.dirty = false
    try {
      mkdirSync(dirname(this.file), { recursive: true })
      const tmp = `${this.file}.tmp`
      writeFileSync(tmp, JSON.stringify({ version: 1, settings: this.settings }, null, 1))
      renameSync(tmp, this.file)
    } catch (e) {
      console.warn('[cowork] no se pudieron guardar los ajustes de la interfaz', e)
    }
  }
}

let current: UiSettingsFile | null = null

/** Una vez, al arrancar. */
export function initUiSettings(file: string): void {
  current ??= new UiSettingsFile(file)
}

/**
 * La copia en el espacio (kywai Cloud y acceso web): la interfaz de un navegador o del cliente de escritorio la pide
 * al abrir si su almacén llegó vacío, y le manda cada cambio. Sirve de red para que actualizar el espacio no
 * deje a nadie sin sus ajustes (idioma, tema, color, sonido, cristal…).
 */
export function uiSettingsCopy(): UiSettings {
  return current?.get() ?? {}
}

/** Se escribe ya (no espera): un cambio es raro y el espacio puede pararse al actualizar en cualquier momento. */
export function saveUiSettingsCopy(patch: unknown): void {
  current?.patch(patch)
  current?.flush()
}

/** Un ajuste de la ventana de este equipo (null si no hay o aún no se ha cargado). */
export function uiSetting(key: string): string | null {
  return current?.get()[key] ?? null
}

/** Al cerrar: lo pendiente al disco. */
export function flushUiSettings(): void {
  current?.flush()
}
