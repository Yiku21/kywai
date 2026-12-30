// Dos funciones distintas que usan el mismo nombre de clase en un mismo *.module.css se pisan los estilos sin que lo
// note ninguna prueba: pasó con «¿Dónde se van mis tokens?» (.seg aplastaba el selector de periodo de «Uso y coste») y
// con las miniaturas del chat (.thumb y .thumbs dos veces en Messages.module.css). Esta prueba falla si aparece otra
// clase definida dos veces a primer nivel en el mismo archivo. Las de la lista ya existían a propósito: la segunda
// definición añade algo (una animación, una transición) a la misma pieza. Si añades otra así a propósito, ponla aquí;
// si no, cambia el nombre de la nueva.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

const RAIZ = join(__dirname, '..') // src/renderer/src

const A_PROPOSITO: Record<string, string[]> = {
  'App.module.css': ['leftCol', 'space'],
  'space2d/Space2D.module.css': ['front', 'agent', 'confetti'],
  'ui/usage/CostPanel.module.css': ['dotPaid', 'priceNote', 'text'],
  'ui/header/AudioToggle.module.css': ['rowBtn'],
  'ui/quota/LocalEnginePicker.module.css': ['loading'],
  'ui/files/SyncDialog.module.css': ['meta', 'warn'],
  'ui/settings/ExtensionsTab.module.css': ['okNote', 'textarea'],
  'ui/settings/SettingsDialog.module.css': ['win'],
  'ui/settings/ConnectorsTab.module.css': ['note', 'own'],
  'ui/left/RoutinesView.module.css': ['textarea'],
  'ui/left/LeftPanel.module.css': ['badge', 'tabIcon', 'tabScrollRight'],
  'ui/left/Messages.module.css': ['sharedAskNo'],
  'ui/left/DayBrief.module.css': ['iconWarn', 'link'],
  'ui/left/ConnectAgentsBlock.module.css': ['note'],
  'ui/left/TemplateBar.module.css': ['add', 'textarea'],
  'ui/space/AgentModels.module.css': ['error'],
  'ui/space/ViewGuard.module.css': ['appBroken', 'appTitle'],
  'ui/space/MusicPanel.module.css': ['error', 'queueList', 'resultSub'],
  'ui/pane/BrowserPane.module.css': ['introHint', 'remoteWait'],
  'ui/setup/AddAgent.module.css': ['beta', 'itemNote'],
  'ui/setup/ConfigureAgent.module.css': ['bad'],
  'ui/sidebar/FriendsDialog.module.css': ['danger', 'error'],
  'ui/space/pizarra/PizarraItemView.module.css': ['textoEditar', 'textoForma', 'tablaGrid'],
  'ui/space/pizarra/PizarraPlantillas.module.css': ['destinoOn'],
  'ui/space/pizarra/PizarraSocial.module.css': ['nuevo'],
  'ui/space/pizarra/PizarraView.module.css': ['barraV', 'vaciaSecundario'],
  'ui/sidebar/SearchDialog.module.css': ['hitSnippet', 'matchMore'],
  'ui/preview/viewers/viewers.module.css': ['cellText', 'nbError', 'nbImage'],
  'ui/Header.module.css': ['divider', 'logoBtn', 'title']
}

function modulos(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    if (statSync(p).isDirectory()) return modulos(p)
    return n.endsWith('.module.css') ? [p] : []
  })
}

describe('estilos de cada pieza (*.module.css)', () => {
  it('ninguna clase nueva se define dos veces en el mismo archivo', () => {
    const nuevas: string[] = []
    for (const archivo of modulos(RAIZ)) {
      const rel = relative(RAIZ, archivo).split('\\').join('/')
      const vistas = new Map<string, number>()
      for (const linea of readFileSync(archivo, 'utf8').split('\n')) {
        const m = /^\.([A-Za-z][\w-]*)\s*\{/.exec(linea)
        if (m) vistas.set(m[1], (vistas.get(m[1]) ?? 0) + 1)
      }
      for (const [clase, veces] of vistas) {
        if (veces > 1 && !(A_PROPOSITO[rel] ?? []).includes(clase)) nuevas.push(`${rel}: .${clase}`)
      }
    }
    expect(nuevas).toEqual([])
  })
})
