// Todos los diccionarios a la vez: para el motor (que escribe avisos y respuestas en el idioma de cada cuenta) y las
// pruebas. La interfaz NO lo importa: carga solo el suyo (renderer/src/lib/langPack.ts).
import { en } from './i18n-en'
import { fr } from './i18n-fr'
import { hi } from './i18n-hi'
import { pt } from './i18n-pt'
import { zh } from './i18n-zh'
import { registerDict } from './i18n'

registerDict('en', en)
registerDict('pt', pt)
registerDict('fr', fr)
registerDict('zh', zh)
registerDict('hi', hi)
