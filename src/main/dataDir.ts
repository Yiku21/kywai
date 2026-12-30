import { plataforma } from './plataforma'
import { join } from 'node:path'

// La app se llamaba «AI Cowork» y ahora se llama kywai (productName). La carpeta de datos lleva el
// nombre de la app, así que sin esto las instalaciones que ya hay empezarían de cero. La carpeta se queda con el
// nombre antiguo: %APPDATA%\AI Cowork, ~/Library/Application Support/AI Cowork y ~/.config/AI Cowork.
// Este módulo se importa el primero en index.ts, antes de que nada lea app.getPath('userData').
export const DATA_FOLDER_NAME = 'AI Cowork'

// KYWAI_APPDATA_PRUEBAS: solo para las pruebas de pantalla (scripts/e2e/), que abren la app con una carpeta de datos
// vacía. En macOS la carpeta de siempre no depende de HOME, y sin esto la prueba del Mac mini tocaría la del kywai
// que tiene instalado.
const appData = process.env.KYWAI_APPDATA_PRUEBAS || plataforma().rutaDe('appData')
if (process.env.KYWAI_APPDATA_PRUEBAS) plataforma().setRuta('appData', appData)
plataforma().setRuta('userData', join(appData, DATA_FOLDER_NAME))
