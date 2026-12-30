// Agente local con kywai cloud, en automático: desde la app de escritorio, un solo paso deja el modelo de tu PC
// trabajando con tu equipo de la nube. Enciende «Conectar kywai cloud con este PC», espera a que el espacio lo vea,
// mira el hardware y, si ya tienes modelos (Ollama, LM Studio o Colibri), te deja elegir con el que le va mejor sugerido;
// si no, te deja elegir el programa (Ollama, LM Studio o Colibri, con el que mejor encaja marcado) y lo instala en un
// clic (la app pregunta una vez antes). prepareLocalEngine hace lo mismo con un programa ya elegido, también en la app
// de escritorio sin kywai cloud («Configura Modelo local»).
import { create } from 'zustand'
import type { AgentId, LocalEngine, LocalEngineStatus } from '@shared/types'
import type { HardwareInfo } from '@shared/modelAdvisor'
import { ADVISOR_MODELS, SUPERQWEN_ID, adviseModel, modelLabelOf, fitOfModel, suggestInstalled } from '@shared/modelAdvisor'
import { choiceUrl, LOCAL_CHOICE_LABEL, recommendLocalEngine, type EngineReason, type LocalChoice } from '@shared/localEngines'
import { api, clientBridge } from './api'
import { applyConfig } from '@/store/cowork'
import { t } from './i18n'

export type LocalSetupStep = 'lending' | 'start' | 'install' | 'download' | 'choose' | 'engine' | 'done' | 'error'

/** Un modelo que se puede elegir en el aviso: uno ya descargado o el recomendado para descargar con Ollama. */
export interface LocalSetupOption {
  engine: LocalEngine
  model: string
  label: string
  /** Hay que descargarlo antes (solo el recomendado, con Ollama). */
  pull?: boolean
  fit?: 'fits' | 'slow' | 'tooBig'
}

export interface LocalSetupState {
  agentId: AgentId | null
  step: LocalSetupStep | null
  text: string
  /** Para elegir (paso «choose»): los modelos de tu equipo, de todos los programas. */
  options: LocalSetupOption[]
  /** El que kywai sugiere por el hardware (se puede elegir otro). */
  suggested: string | null
  /** Para elegir el programa (paso «engine»): cómo está cada uno en el equipo y cuál encaja mejor. */
  engines: LocalEngineStatus[]
  recommended: { engine: LocalEngine; reason: EngineReason } | null
  setState: (patch: Partial<Omit<LocalSetupState, 'setState'>>) => void
}

export const useLocalSetup = create<LocalSetupState>((set) => ({
  agentId: null,
  step: null,
  text: '',
  options: [],
  suggested: null,
  engines: [],
  recommended: null,
  setState: (patch) => set(patch)
}))

/**
 * Cuánto se espera a que el espacio vea el equipo (cada 3 s): un minuto, porque si el espacio se está actualizando
 * tarda en volver y con 30 s salía «aún no ve este equipo» aunque todo estuviera bien.
 */
const DEVICE_TRIES = 20

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

/** ¿Se puede hacer todo solo? Solo en la app de escritorio conectada a kywai cloud. */
export async function canAutoSetup(): Promise<boolean> {
  const cb = clientBridge()
  if (!cb?.lendState || !cb.setLending) return false
  return (await cb.lendState().catch(() => null)) !== null
}

function sameModel(a: string, id: string): boolean {
  return a === id || a === `${id}:latest` || a.split('@')[0] === id
}

/** Espera a que el espacio vea el equipo (y, si se pide, ese motor encendido). */
async function waitFor(check: (list: LocalEngineStatus[]) => boolean, tries: number): Promise<LocalEngineStatus[]> {
  let list: LocalEngineStatus[] = []
  for (let i = 0; i < tries; i++) {
    list = (await api?.listLocalEngines().catch(() => [])) ?? []
    if (check(list)) break
    await sleep(3000)
  }
  return list
}

/** «MacBook-Pro» y «macbook-pro.local» son el mismo equipo. */
export function sameDevice(a: string | undefined, b: string | undefined): boolean {
  const n = (v: string | undefined): string => (v ?? '').trim().toLowerCase().replace(/\.local$/, '')
  return !!n(a) && n(a) === n(b)
}

/**
 * Espera a que el espacio vea ESTE equipo prestando (no otro de la misma cuenta que siga encendido). Si la app no sabe
 * su nombre, o no llega a verse como el que presta, vale cualquier equipo (como antes).
 */
async function waitForThisDevice(): Promise<LocalEngineStatus[]> {
  const here = (await clientBridge()?.info?.().catch(() => null))?.device
  if (here) {
    const list = await waitFor((l) => l.some((e) => sameDevice(e.device, here)), DEVICE_TRIES)
    if (list.some((e) => sameDevice(e.device, here))) return list
  }
  return waitFor((l) => l.some((e) => !!e.device), here ? 2 : DEVICE_TRIES)
}

const ENGINE_NAME: Record<LocalEngine, string> = { ollama: 'Ollama', lmstudio: 'LM Studio', colibri: 'Colibri' }

/** Lo que dice el propio PC cuando el espacio no lo ve (sin conexión, un rechazo…), para no dar un aviso a ciegas. */
async function lendError(): Promise<string | null> {
  const st = await clientBridge()?.lendState?.().catch(() => null)
  return st?.error ?? null
}

let running = false

/** «qwen3:14b» → «Qwen3 14B», como sale en el catálogo de LM Studio. */
function catalogName(id: string): string {
  const [base, size] = id.split(':')
  return `${base.charAt(0).toUpperCase()}${base.slice(1)}${size ? ` ${size.toUpperCase()}` : ''}`
}

type Say = (step: LocalSetupStep, text: string, extra?: Partial<LocalSetupState>) => void
type Advised = ReturnType<typeof adviseModel>['recommended']

/** Baja con Ollama el modelo que le va bien al equipo; al terminar queda elegido para el agente (pullLocalModel con agentId). */
async function downloadRecommended(agentId: AgentId, rec: Advised, say: Say): Promise<boolean> {
  if (!rec) {
    say('error', t('Este equipo no tiene memoria suficiente para un modelo local que trabaje bien: mejor un agente en la nube.'))
    return false
  }
  say('download', t('Descargando {model} en tu equipo (el que le va bien)…', { model: rec.id }))
  await api!.pullLocalModel(rec.id, agentId)
  return true
}

/**
 * Los modelos que solo se bajan si la persona los elige (SuperQwen 3.8 27B, sin filtros de seguridad; Mellum 2.1, para
 * programar) como una opción más para descargar con Ollama, solo si caben en el equipo. Nunca son el sugerido.
 */
function addOptIn(options: LocalSetupOption[], hw: HardwareInfo | null): void {
  const advice = hw ? adviseModel(hw) : null
  for (const m of ADVISOR_MODELS) {
    if (!m.optIn || options.some((o) => sameModel(o.model, m.id))) continue
    const fit = advice?.options.find((o) => o.model.id === m.id)?.fit
    if (fit === 'tooBig' || fit === 'noDisk') continue
    if (!advice && m.id !== SUPERQWEN_ID) continue
    options.push({ engine: 'ollama', model: m.id, label: t('{model} ({pick}, descargar, {n} GB)', { model: m.label ?? m.id, pick: t(m.pick ?? 'a elegir'), n: m.downloadGB.toLocaleString() }), pull: true, fit: fit === 'slow' ? 'slow' : 'fits' })
  }
}

/** Los modelos de un programa para elegir, con el que le va mejor al equipo marcado. */
function optionsFrom(engine: LocalEngine, status: LocalEngineStatus, hw: HardwareInfo | null, rec: Advised): { options: LocalSetupOption[]; suggested: string | null } {
  const options: LocalSetupOption[] = status.models.map((m) => {
    const fit = hw ? fitOfModel(m.id, hw) : null
    return { engine, model: m.id, label: modelLabelOf(m.id) === m.id ? m.label : modelLabelOf(m.id), ...(fit ? { fit } : {}) }
  })
  const suggested = (hw && suggestInstalled(options.map((o) => o.model), hw)) || null
  if (engine === 'ollama' && rec && !options.some((o) => sameModel(o.model, rec.id))) {
    options.push({ engine, model: rec.id, label: t('{model} (descargar, {n} GB)', { model: rec.id, n: rec.downloadGB.toLocaleString() }), pull: true, fit: 'fits' })
  }
  if (engine === 'ollama') addOptIn(options, hw)
  return { options, suggested: suggested ? `${engine}:${suggested}` : null }
}

function chooseFrom(engine: LocalEngine, status: LocalEngineStatus, hw: HardwareInfo | null, rec: Advised, say: Say, name = ENGINE_NAME[engine]): void {
  const { options, suggested } = optionsFrom(engine, status, hw, rec)
  say('choose', t('{engine} está listo. Elige el modelo de tu agente local:', { engine: name }), { options, suggested })
}

/** Pasa el agente al programa y modelo elegidos y trae la configuración nueva a la app al momento. */
async function applyLocal(agentId: AgentId, option: LocalSetupOption): Promise<void> {
  const a = api!
  await a.setLocalAgent({ agentId, engine: option.engine, model: option.model, modelLabel: option.label.slice(0, 24) })
  await a.getConfig?.().then(applyConfig).catch(() => undefined)
}

/**
 * Deja listo el agente local `agentId`. Si el equipo ya tiene modelos (en Ollama, LM Studio o Colibri), no elige por ti:
 * enseña la lista con el que le va mejor sugerido y tú decides (chooseLocalModel). Si no tiene ninguno, enciende el
 * servidor de LM Studio si está instalado o instala Ollama y descarga el recomendado. Devuelve false si queda esperando
 * tu elección o no se pudo (el motivo queda en useLocalSetup).
 */
export async function autoSetupLocal(agentId: AgentId): Promise<boolean> {
  const cb = clientBridge()
  const a = api
  if (!a || !cb?.setLending || running) return false
  running = true
  const say: Say = (step, text, extra = {}) =>
    useLocalSetup.getState().setState({ agentId, step, text, options: [], suggested: null, engines: [], recommended: null, ...extra })
  try {
    say('lending', t('Conectando tu equipo con kywai cloud…'))
    await cb.setLending(true)
    let list = await waitForThisDevice()
    if (!list.some((e) => !!e.device)) {
      const why = await lendError()
      say('error', why ? t('Tu kywai cloud aún no ve este equipo: {why}', { why }) : t('Tu kywai cloud aún no ve este equipo. Comprueba la conexión y vuelve a probar.'))
      return false
    }

    const hw = (await a.localHardware?.().catch(() => null))?.hardware ?? null
    const rec = hw ? adviseModel(hw).recommended : null
    const find = (engine: LocalEngine): LocalEngineStatus | undefined => list.find((e) => e.engine === engine)

    // LM Studio instalado con su servidor apagado (y nada más encendido): se enciende, sin instalar nada.
    if (!list.some((e) => e.running) && find('lmstudio')?.installed && cb.startEngine) {
      say('start', t('Encendiendo el servidor de LM Studio en tu equipo…'))
      await cb.startEngine('lmstudio').catch(() => undefined)
      list = await waitFor((l) => !!l.find((e) => e.engine === 'lmstudio')?.running, 15)
    }

    // Ya hay modelos: tú eliges (de cualquier programa), con la sugerencia marcada.
    const options: LocalSetupOption[] = list
      .filter((e) => e.running)
      .flatMap((e) =>
        e.models.map((m) => {
          const fit = hw ? fitOfModel(m.id, hw) : null
          return { engine: e.engine, model: m.id, label: modelLabelOf(m.id) === m.id ? m.label : modelLabelOf(m.id), ...(fit ? { fit } : {}) }
        })
      )
    if (options.length > 0) {
      const ollamaOn = !!find('ollama')?.running
      const suggested = (hw && suggestInstalled(options.map((o) => o.model), hw)) || null
      // El recomendado aún sin descargar, como una opción más (solo con Ollama encendido).
      if (ollamaOn && rec && !options.some((o) => o.engine === 'ollama' && sameModel(o.model, rec.id))) {
        options.push({ engine: 'ollama', model: rec.id, label: t('{model} (descargar, {n} GB)', { model: rec.id, n: rec.downloadGB.toLocaleString() }), pull: true, fit: 'fits' })
      }
      if (ollamaOn) addOptIn(options, hw)
      const engines = [...new Set(options.filter((o) => !o.pull).map((o) => ENGINE_NAME[o.engine]))].join(', ')
      say('choose', t('Tu equipo ya tiene modelos en {engines}. Elige cuál usa tu agente local:', { engines }), {
        options,
        // Para «Usar otro programa»: el selector de Ollama, LM Studio, Colibri y AirLLM.
        engines: list,
        recommended: recommendLocalEngine(list),
        suggested: suggested ? `${options.find((o) => o.model === suggested)?.engine}:${suggested}` : null
      })
      return false
    }

    // Ollama ya encendido sin modelos: se baja el que le va bien, como siempre.
    if (find('ollama')?.running) return await downloadRecommended(agentId, rec, say)
    // Sin nada que funcione: tú eliges el programa, con el que mejor encaja marcado (antes se instalaba Ollama sin preguntar).
    say('engine', t('Elige con qué programa corre tu modelo local. kywai lo instala en un clic:'), { engines: list, recommended: recommendLocalEngine(list) })
    return false
  } catch (e) {
    say('error', (e as Error).message || t('Error desconocido'))
    return false
  } finally {
    running = false
  }
}

/**
 * Estás en un equipo que aún no presta sus modelos mientras tu agente local usa los de otro (abriste kywai en el
 * MacBook y el agente sigue con lo del PC): se enciende el préstamo aquí y el espacio pasa solo el agente a lo mejor que
 * tenga este equipo (localByDevice.ts), con el aviso «Ahora usas…». Si aquí no hay ningún programa de modelos encendido,
 * se sigue como al añadir el agente: enciende LM Studio si está, o propone el programa que mejor encaja.
 */
export async function adoptThisDevice(agentId: AgentId): Promise<boolean> {
  const cb = clientBridge()
  if (!api || !cb?.setLending || running) return false
  await cb.setLending(true)
  const here = (await cb.info?.().catch(() => null))?.device
  const list = await waitForThisDevice()
  const mine = list.filter((e) => (here ? sameDevice(e.device, here) : !!e.device))
  if (mine.some((e) => e.running && e.models.length > 0)) return true
  return autoSetupLocal(agentId)
}

/**
 * Deja listo el agente local con el programa que eligió la persona: lo instala si falta (en kywai cloud, en el PC que
 * presta sus modelos y con la pregunta nativa de la app; en la app de escritorio, como el asistente), lo enciende y le
 * deja elegir el modelo. Con Ollama sin modelos baja el que le va bien; LM Studio los baja desde su propio catálogo.
 */
export async function prepareLocalEngine(agentId: AgentId, choice: LocalChoice): Promise<boolean> {
  const a = api
  if (!a || running) return false
  running = true
  const say: Say = (step, text, extra = {}) =>
    useLocalSetup.getState().setState({ agentId, step, text, options: [], suggested: null, engines: [], recommended: null, ...extra })
  const name = LOCAL_CHOICE_LABEL[choice]
  // AirLLM y Strata no son un motor propio: su servidor se usa por la dirección de Colibri.
  const airllm = choice === 'airllm'
  const viaUrl = choiceUrl(choice)
  const engine: LocalEngine = choice === 'airllm' || choice === 'strata' ? 'colibri' : choice
  try {
    const cb = clientBridge()
    const cloud = await canAutoSetup()
    if (cloud) {
      say('lending', t('Conectando tu equipo con kywai cloud…'))
      await cb!.setLending!(true)
      const seen = await waitForThisDevice()
      if (!seen.some((e) => !!e.device)) {
        const why = await lendError()
        say('error', why ? t('Tu kywai cloud aún no ve este equipo: {why}', { why }) : t('Tu kywai cloud aún no ve este equipo. Comprueba la conexión y vuelve a probar.'))
        return false
      }
    }
    const status = async (): Promise<LocalEngineStatus | undefined> => ((await a.listLocalEngines().catch(() => [])) ?? []).find((e) => e.engine === engine)
    const isOn = (l: LocalEngineStatus[]): boolean => !!l.find((e) => e.engine === engine)?.running
    let st = await status()
    const bridged = !!st?.bridge
    if (bridged && !cloud) {
      // kywai cloud en el navegador: no se puede instalar nada en el PC desde aquí.
      say('error', t('Abre la app de escritorio de kywai en tu PC para instalar {engine} allí.', { engine: name }))
      return false
    }

    // AirLLM y Strata: su instalación se puede repetir y es también la que enciende su servidor (si ya está, va rápido).
    if (viaUrl || (!st?.running && !st?.installed)) {
      say(
        'install',
        airllm
          ? t('Instalando AirLLM en este equipo (con PyTorch: puede tardar un buen rato)…')
          : choice === 'strata'
            ? t('Preparando Strata en este equipo (la primera vez baja su motor y un modelo: puede tardar un buen rato)…')
            : t('Instalando {engine} en este equipo…', { engine: name })
      )
      const r = cloud ? await cb!.installEngine!(choice) : await a.setupInstall(choice)
      if (!r.ok) {
        const cancelled = 'cancelled' in r && !!r.cancelled
        say(cancelled ? 'done' : 'error', cancelled ? t('Instalación cancelada') : r.message)
        return false
      }
      // En la app de escritorio, el agente local apunta a su servidor (en kywai cloud lo hace la app del PC).
      if (viaUrl && !cloud) await a.setColibriUrl(viaUrl)
      st = viaUrl ? (await waitFor(isOn, 20)).find((e) => e.engine === engine) : await status()
    }
    if (!st?.running) {
      say('start', t('Encendiendo {engine} en tu equipo…', { engine: name }))
      if (cloud && engine === 'lmstudio' && cb?.startEngine) await cb.startEngine('lmstudio').catch(() => undefined)
      else if (!cloud && st?.canStart) await a.startLocalServer(engine).catch(() => undefined)
      const list = await waitFor(isOn, engine === 'colibri' ? 60 : 20)
      st = list.find((e) => e.engine === engine)
      if (!st?.running) {
        say('error', airllm
          ? t('AirLLM está instalado, pero su servidor no responde: vuelve a pulsar AirLLM para encenderlo.')
          : choice === 'strata'
          ? t('Strata está instalado, pero su servidor no responde: abre una terminal, escribe «strata launch» y vuelve a pulsar Strata.')
          : engine === 'ollama'
          ? t('Ollama está instalado, pero aún no responde: ábrelo en tu equipo y vuelve a probar.')
          : engine === 'lmstudio'
            ? t('LM Studio está instalado, pero su servidor no responde: ábrelo y vuelve a probar.')
            : t('Colibri está instalado, pero aún no responde (cargar el modelo puede tardar minutos): vuelve a probar en un rato.'))
        return false
      }
    }

    const hw = (await a.localHardware?.().catch(() => null))?.hardware ?? null
    const rec = hw ? adviseModel(hw).recommended : null
    if (st.models.length > 0) {
      // Lo eligió la persona: el agente pasa YA a este programa (con el modelo sugerido o el primero) y la lista queda
      // abierta por si quiere otro modelo. Antes solo enseñaba la lista y el agente seguía en el programa de antes.
      const { options, suggested } = optionsFrom(engine, st, hw, rec)
      const pick = options.find((o) => `${o.engine}:${o.model}` === suggested) ?? options.find((o) => !o.pull)
      if (pick) {
        await applyLocal(agentId, pick)
        say('choose', t('Listo: tu agente local usa {model} de {engine}. Si quieres otro modelo, elígelo aquí:', { model: pick.label, engine: name }), {
          options,
          suggested: `${pick.engine}:${pick.model}`
        })
        return true
      }
      chooseFrom(engine, st, hw, rec, say, name)
      return false
    }
    if (engine === 'ollama') return await downloadRecommended(agentId, rec, say)
    say('error', engine === 'lmstudio'
      ? rec
        ? t('LM Studio está listo, pero aún no tiene modelos: descarga en su catálogo uno de unos {n} GB (por ejemplo {model}) y vuelve a probar.', { n: rec.downloadGB.toLocaleString(), model: catalogName(rec.id) })
        : t('LM Studio está encendido pero no tiene modelos: descarga uno en LM Studio y vuelve a probar.')
      : t('Colibri está encendido, pero no sirve ningún modelo todavía: vuelve a probar cuando termine de cargarlo.'))
    return false
  } catch (e) {
    say('error', (e as Error).message || t('Error desconocido'))
    return false
  } finally {
    running = false
  }
}

/** Lo que eligió el usuario en el aviso: se usa ya o, si es el recomendado sin descargar, se descarga y queda elegido. */
export async function chooseLocalModel(option: LocalSetupOption): Promise<boolean> {
  const a = api
  const st = useLocalSetup.getState()
  if (!a || !st.agentId) return false
  const agentId = st.agentId
  try {
    if (option.pull) {
      st.setState({ step: 'download', text: t('Descargando {model} en tu equipo…', { model: option.model }), options: [] })
      await a.pullLocalModel(option.model, agentId)
      return true
    }
    await applyLocal(agentId, option)
    st.setState({ step: 'done', text: t('Listo: tu agente local usa {model} de {engine}.', { model: option.label, engine: ENGINE_NAME[option.engine] }), options: [] })
    return true
  } catch (e) {
    st.setState({ step: 'error', text: (e as Error).message || t('Error desconocido'), options: [] })
    return false
  }
}
