// Entrada de la interfaz. Antes de importar la app se carga solo el diccionario del idioma de este dispositivo
// (lib/langPack.ts): hay textos que se traducen al cargar cada módulo, así que tiene que estar antes que ellos.
//
// Antes de todo eso, en la interfaz que se abre desde el espacio (navegador o cliente de escritorio), se recuperan los
// ajustes que al almacén de la página le falten (lib/uiSettingsBackup.ts): idioma, tema y demás se leen al cargar.
import { startUiSettingsBackup } from './lib/uiSettingsBackup'

void startUiSettingsBackup()
  .catch(() => undefined)
  .then(async () => {
    const [{ lang }, { loadLangPacks }] = await Promise.all([import('./lib/i18n'), import('./lib/langPack')])
    await loadLangPacks(lang())
    await import('./start')
  })
