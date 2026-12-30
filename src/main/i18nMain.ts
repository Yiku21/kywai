// Los diccionarios del motor, leídos al pedir cada idioma y no al arrancar. src/compilar/nucleo.config.ts compila cada
// src/shared/i18n-xx.ts aparte, como out/main/i18n-xx.js; aquí se dice cómo leerlo. Antes el motor cargaba los cinco
// al abrir (3 MB de código y unos 15 MB de memoria), también en cada espacio de kywai cloud, aunque solo usara uno.
// Si un archivo faltara, los textos de ese idioma salen en inglés o en español, como cuando falta una traducción.
import { AsyncLocalStorage } from 'node:async_hooks'
import { join } from 'node:path'
import { isLang, registerDictLoader, setLangOverride, type Lang } from '@shared/i18n'

type Pack = Exclude<Lang, 'es'>

const PACKS: readonly Pack[] = ['en', 'pt', 'fr', 'zh', 'hi']

/** Lee out/main/i18n-xx.js (CommonJS, exporta el diccionario con el nombre del idioma). */
function readPack(id: Pack): Record<string, string> | undefined {
  // Un require con la ruta montada al momento: así el empaquetador lo deja tal cual y no mete el diccionario en index.js.
  const mod = require(join(__dirname, `i18n-${id}.js`)) as Partial<Record<Pack, Record<string, string>>>
  return mod[id]
}

for (const id of PACKS) registerDictLoader(id, () => readPack(id))

// El idioma de una llamada: el motor guarda uno solo para toda la cuenta (el que eligió el último dispositivo), pero la
// ventana que pide algo (por ejemplo «Probar» un agente) puede estar en otro. Dentro de `inLang`, los textos del motor
// salen en el idioma de quien lo pidió; fuera, en el de la cuenta.
const langScope = new AsyncLocalStorage<Lang>()
setLangOverride(() => langScope.getStore())

/** Ejecuta `fn` escribiendo los textos del motor en ese idioma (si no es uno de kywai, en el de la cuenta). */
export function inLang<T>(id: unknown, fn: () => T): T {
  return isLang(id) ? langScope.run(id, fn) : fn()
}
