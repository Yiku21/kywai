import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react'
import { Check, Cpu, Download, ExternalLink, Gauge, Loader2, Play, RefreshCw, Server, Sparkles, X } from 'lucide-react'
import type { AgentConfig, LocalEngine, LocalEngineStatus, LocalModel, LocalServerFound } from '@shared/types'
import { LOCAL_ENGINES, LOCAL_ENGINE_LABEL, isLocalEngine } from '@shared/localEngines'
import { GALL_URL, adviseModel, hardwareSummary, type HardwareInfo, type ModelFit } from '@shared/modelAdvisor'
import { api, clientBridge } from '@/lib/api'
import { autoSetupLocal, useLocalSetup } from '@/lib/localAutoSetup'
import { fileSize } from '@/lib/format'
import { useCowork } from '@/store/cowork'
import { cx, errorText } from '../common/util'
import u from '../common/ui.module.css'
import q from './QuotaPopover.module.css'
import s from './LocalConfig.module.css'
import { t } from '@/lib/i18n'

const ENGINE_LABEL = LOCAL_ENGINE_LABEL

const COLIBRI_REPO = 'https://github.com/JustVugg/colibri'

/** Sugerencias para descargar con Ollama (se puede escribir cualquier otro). */
const OLLAMA_SUGGESTIONS = ['qwen3.6:27b', 'gpt-oss:20b', 'gemma4:12b', 'qwen3.5:9b', 'qwen3.5:4b', 'qwen3:1.7b']

function isLocal(a: AgentConfig): boolean {
  return isLocalEngine(a.provider)
}

/** Nombre sugerido para el agente según la familia del modelo. */
function suggestName(model: LocalModel): string | null {
  const t = `${model.id} ${model.label}`.toLowerCase()
  const families: [RegExp, string][] = [
    [/gemma/, 'Gemma'],
    [/qwen/, 'Qwen'],
    [/llama/, 'Llama'],
    [/deepseek/, 'DeepSeek'],
    [/mistral|magistral/, 'Mistral'],
    [/phi/, 'Phi'],
    [/granite/, 'Granite']
  ]
  return families.find(([re]) => re.test(t))?.[1] ?? null
}

/** Etiqueta corta del modelo para la tarjeta del robot. */
function shortLabel(engine: LocalEngine, model: LocalModel): string {
  if (engine !== 'ollama') return model.label.slice(0, 24)
  const [name, tag] = model.id.split(':')
  const pretty = name.replace(/(^|[-_.])(\w)/g, (_, sep: string, c: string) => `${sep === '' ? '' : ' '}${c.toUpperCase()}`)
  return `${pretty}${tag && tag !== 'latest' ? ` ${tag.toUpperCase()}` : ''}`.slice(0, 24)
}

const FIT_LABEL: Record<ModelFit, string> = {
  recommended: 'Recomendado',
  fits: 'Cabe',
  slow: 'Lento aquí',
  tooBig: 'No cabe',
  noDisk: 'Sin espacio'
}

/** ¿Ya está descargado? («qwen3:8b» es el mismo que «qwen3:8b» o «qwen3:8b:latest».) */
function hasModel(models: LocalModel[], id: string): LocalModel | undefined {
  return models.find((m) => m.id === id || m.id === `${id}:latest` || m.id.split('@')[0] === id)
}

/**
 * Antes de elegir modelo: lo que tiene el equipo donde va a correr (este o, en kywai cloud, el que presta sus modelos)
 * y el modelo que le va bien, con su botón para descargarlo o usarlo.
 */
function HardwareAdvice({
  hw,
  device,
  engine,
  models,
  canPull,
  busy,
  onUse,
  onPull,
  onPick
}: {
  hw: HardwareInfo
  device?: string
  engine: LocalEngine
  models: LocalModel[]
  canPull: boolean
  busy: boolean
  onUse: (m: LocalModel) => void
  onPull: (id: string) => void
  onPick: (id: string) => void
}) {
  const advice = useMemo(() => adviseModel(hw), [hw])
  const rec = advice.recommended
  const installed = rec ? hasModel(models, rec.id) : undefined
  const where =
    advice.runsOn === 'gpu'
      ? t('Correrá en la tarjeta gráfica: rápido.')
      : advice.runsOn === 'apple'
        ? t('Correrá en la memoria unificada del chip: rápido.')
        : t('Sin tarjeta gráfica compatible, correrá en el procesador: más lento.')
  return (
    <div className={s.advice} role="group" aria-label={t('Modelo recomendado para tu equipo')}>
      <span className={s.adviceTitle}>
        <Gauge size={12} aria-hidden="true" /> {device ? t('Lo que le va a «{device}»', { device }) : t('Lo que le va a este equipo')}
      </span>
      <span className={s.adviceHw}>{hardwareSummary(hw, t)}</span>
      {rec ? (
        <div className={s.adviceRec}>
          <span className={s.modelText}>
            <span className={s.modelName}>
              {rec.id} <span className={s.badge}>{t('Recomendado')}</span>
            </span>
            <span className={s.modelMeta}>
              {t(rec.note)} · {t('descarga de {n} GB', { n: rec.downloadGB.toLocaleString() })}
            </span>
          </span>
          {installed ? (
            <button type="button" className={cx(u.btn, u.btnSm)} onClick={() => onUse(installed)} disabled={busy}>
              <Check size={13} aria-hidden="true" /> {t('Elegir')}
            </button>
          ) : engine === 'ollama' && canPull ? (
            <button type="button" className={cx(u.btn, u.btnSm, u.btnPrimary)} onClick={() => onPull(rec.id)} disabled={busy}>
              <Download size={13} aria-hidden="true" /> {t('Descargar')}
            </button>
          ) : null}
        </div>
      ) : (
        <p className={q.muted}>{t('Este equipo no tiene memoria suficiente para un modelo local que trabaje bien: mejor un agente en la nube.')}</p>
      )}
      <p className={q.muted}>
        {where}
        {rec && !installed && engine !== 'ollama' ? ` ${t('Busca en {engine} un modelo de tamaño parecido ({n} GB).', { engine: ENGINE_LABEL[engine], n: rec.downloadGB.toLocaleString() })}` : ''}
        {advice.weak && rec ? ` ${t('Tu equipo va justo: para tareas grandes, mejor un agente en la nube.')}` : ''}
      </p>
      {advice.gall && (
        <p className={q.muted}>
          {t('Para programar, en tu Mac también va Inkling 2 Mini con la app gratuita Gall: ábrela y kywai la encuentra sola en el motor Colibri (botón «Usar»).')}{' '}
          <a href={GALL_URL} target="_blank" rel="noreferrer">
            {t('Ver Gall')}
          </a>
        </p>
      )}
      {engine === 'ollama' && (
        <details className={s.adviceMore}>
          <summary>{t('Ver los demás tamaños')}</summary>
          {advice.options.map((o) => (
            <button
              key={o.model.id}
              type="button"
              className={s.adviceRow}
              onClick={() => onPick(o.model.id)}
              disabled={o.fit === 'tooBig' || o.fit === 'noDisk'}
              title={t(o.model.note)}
            >
              <span>{o.model.label ?? o.model.id}</span>
              <span className={s.modelMeta}>{o.model.downloadGB.toLocaleString()} GB</span>
              <span className={cx(s.fit, s[`fit_${o.fit}`])}>{t(FIT_LABEL[o.fit])}</span>
            </button>
          ))}
        </details>
      )}
    </div>
  )
}

/** Configuración del agente local: motor, modelo, nombre, descarga y límite de uso. */
export function LocalConfig({ groupId, unlimited }: { groupId: string; unlimited: boolean }) {
  const configAgents = useCowork((st) => st.config.agents)
  const colibriUrl = useCowork((st) => st.config.colibriUrl) ?? ''
  const [url, setUrl] = useState(colibriUrl)
  const pull = useCowork((st) => st.localPull)
  const agent = useMemo(() => configAgents.find((a) => a.enabled && isLocal(a) && a.quotaGroupId === groupId), [configAgents, groupId])

  const [engines, setEngines] = useState<LocalEngineStatus[] | null>(null)
  const [hw, setHw] = useState<{ hardware: HardwareInfo; device?: string } | null>(null)
  const [loading, setLoading] = useState(false)
  const [engine, setEngine] = useState<LocalEngine>((agent?.provider as LocalEngine) ?? 'lmstudio')
  const [choice, setChoice] = useState<string>(agent?.model ?? '')
  const [name, setName] = useState(agent?.name ?? '')
  // El nombre sigue al del modelo: si cambia solo, el campo lo enseña (si no, guardar lo daría por un renombrado a mano).
  useEffect(() => setName(agent?.name ?? ''), [agent?.name])
  const [download, setDownload] = useState('')
  const [busy, setBusy] = useState<null | 'save' | 'start' | 'unlimited' | 'pull' | 'url' | 'install' | 'use'>(null)
  const [confirmInstall, setConfirmInstall] = useState(false)
  const setupLog = useCowork((st) => st.setupLog)
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  const setupStep = useLocalSetup((st) => st.step)
  const setupBusy = setupStep === 'lending' || setupStep === 'install'

  const refresh = useCallback(async () => {
    if (!api) return
    setLoading(true)
    try {
      const [list, hardware] = await Promise.all([api.listLocalEngines(), api.localHardware?.().catch(() => null) ?? Promise.resolve(null)])
      setEngines(list)
      setHw(hardware ?? null)
    } catch (e) {
      setMsg({ tone: 'error', text: errorText(e) })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  // Al terminar una descarga se recarga la lista de modelos.
  useEffect(() => {
    if (pull?.status === 'done') void refresh()
  }, [pull?.status, refresh])

  if (!api || !agent) return null

  const installLine = [...setupLog].reverse().find((l) => l.toolId === engine)?.line ?? ''

  const status = engines?.find((e) => e.engine === engine)
  const models = status?.models ?? []
  // Otros servidores compatibles con OpenAI que responden en este equipo (llama.cpp, Jan…): van por la dirección de Colibri.
  const found = engines?.find((e) => e.engine === 'colibri')?.found ?? []
  const foundInUse = found.find((f) => f.url === colibriUrl)
  /** El nombre de la pestaña: con la dirección de un servidor encontrado, el suyo («llama.cpp»). */
  const engineLabel = (en: LocalEngine): string => (en === 'colibri' && foundInUse ? foundInUse.name : ENGINE_LABEL[en])
  const current = agent.provider === engine ? agent.model : ''
  const selected = models.find((m) => m.id === choice)
  const dirty = !!selected && (selected.id !== agent.model || engine !== agent.provider || (name.trim() && name.trim() !== agent.name))
  const pulling = pull && (pull.status === 'starting' || pull.status === 'downloading' || pull.status === 'verifying')
  const pct = pull?.total ? Math.min(100, ((pull.completed ?? 0) / pull.total) * 100) : null

  function pick(m: LocalModel): void {
    setChoice(m.id)
    const suggested = suggestName(m)
    if (suggested) setName(suggested)
    setMsg(null)
  }

  async function save(): Promise<void> {
    if (!api || !selected || busy) return
    setBusy('save')
    setMsg(null)
    try {
      await api.setLocalAgent({ agentId: agent!.id, engine, model: selected.id, modelLabel: shortLabel(engine, selected), name: name.trim() || undefined })
      setMsg({ tone: 'ok', text: t('Listo: {agent} usará {label} con {engine}.', { agent: name.trim() || agent!.name, label: selected.label, engine: ENGINE_LABEL[engine] }) })
    } catch (e) {
      setMsg({ tone: 'error', text: errorText(e) })
    } finally {
      setBusy(null)
    }
  }

  async function startServer(): Promise<void> {
    if (!api || busy) return
    setBusy('start')
    setMsg(null)
    try {
      const cb = clientBridge()
      if (status?.bridge && engine === 'lmstudio' && cb?.startEngine) {
        // En kywai cloud lo enciende la app de escritorio en tu equipo; el espacio lo ve en su siguiente consulta.
        await cb.startEngine('lmstudio')
        for (let i = 0; i < 10; i++) {
          const list = await api.listLocalEngines()
          setEngines(list)
          if (list.find((e) => e.engine === 'lmstudio')?.running) break
          await new Promise((r) => setTimeout(r, 3000))
        }
      } else await api.startLocalServer(engine)
      await refresh()
      setMsg({ tone: 'ok', text: t('Servidor de {engine} encendido.', { engine: ENGINE_LABEL[engine] }) })
    } catch (e) {
      setMsg({ tone: 'error', text: errorText(e) })
    } finally {
      setBusy(null)
    }
  }

  /** Usa un servidor encontrado: guarda su dirección y enseña sus modelos para elegir uno. */
  async function useFound(f: LocalServerFound): Promise<void> {
    if (!api?.setColibriUrl || busy) return
    setBusy('use')
    setMsg(null)
    try {
      await api.setColibriUrl(f.url)
      setUrl(f.url)
      setChoice('')
      await refresh()
      setMsg({ tone: 'ok', text: t('Listo: el agente local puede usar {name}. Elige el modelo abajo.', { name: f.name }) })
    } catch (e) {
      setMsg({ tone: 'error', text: errorText(e) })
    } finally {
      setBusy(null)
    }
  }

  async function saveUrl(): Promise<void> {
    if (!api?.setColibriUrl || busy) return
    setBusy('url')
    setMsg(null)
    try {
      await api.setColibriUrl(url.trim())
      await refresh()
      setMsg({ tone: 'ok', text: url.trim() ? t('Dirección guardada: kywai usará ese servidor.') : t('Vuelve a usar la dirección de la instalación de Colibri.') })
    } catch (e) {
      setMsg({ tone: 'error', text: errorText(e) })
    } finally {
      setBusy(null)
    }
  }

  /** Instala el motor como el asistente instala los agentes (Homebrew, winget o su propio instalador). */
  async function install(): Promise<void> {
    if (!api || busy) return
    // Colibri descarga un modelo de 19 GB o más: se pide un segundo toque.
    if (engine === 'colibri' && !confirmInstall) {
      setConfirmInstall(true)
      return
    }
    setConfirmInstall(false)
    setBusy('install')
    setMsg(null)
    try {
      const r = await api.setupInstall(engine)
      await refresh()
      setMsg({ tone: r.ok ? 'ok' : 'error', text: r.ok ? t('{engine} instalado. Elige el modelo abajo.', { engine: ENGINE_LABEL[engine] }) : r.message })
    } catch (e) {
      setMsg({ tone: 'error', text: errorText(e) })
    } finally {
      setBusy(null)
    }
  }

  async function startPull(which?: string): Promise<void> {
    const model = (which ?? download).trim()
    if (!api || !model || busy || pulling) return
    setBusy('pull')
    setMsg(null)
    try {
      await api.pullLocalModel(model, agent!.id)
      setChoice(model)
    } catch (e) {
      setMsg({ tone: 'error', text: errorText(e) })
    } finally {
      setBusy(null)
    }
  }

  async function prepareAll(): Promise<void> {
    setMsg(null)
    await autoSetupLocal(agent!.id)
    await refresh()
  }

  async function toggleUnlimited(): Promise<void> {
    if (!api || busy) return
    setBusy('unlimited')
    try {
      await api.setQuotaUnlimited(groupId, !unlimited)
    } catch (e) {
      setMsg({ tone: 'error', text: errorText(e) })
    } finally {
      setBusy(null)
    }
  }

  return (
    <section className={q.budget} aria-label={t('Configuración del agente local')}>
      <div className={q.budgetHead}>
        <h4 className={q.sectionTitle}>
          <Cpu size={13} aria-hidden="true" /> {t('Agente local')}
        </h4>
        <button type="button" className={cx(u.btn, u.btnSm, u.btnGhost)} onClick={() => void refresh()} disabled={loading} title={t('Volver a comprobar')}>
          <RefreshCw size={13} aria-hidden="true" className={loading ? s.spin : undefined} />
          <span className="sr-only">{t('Volver a comprobar')}</span>
        </button>
      </div>

      <div className={s.engines} role="tablist" aria-label={t('Motor local')}>
        {LOCAL_ENGINES.map((en) => {
          const st = engines?.find((e) => e.engine === en)
          const state = !st ? 'unknown' : st.bridge ? (st.running ? 'on' : 'off') : !st.installed ? (st.found?.length ? 'found' : 'missing') : st.running ? 'on' : 'off'
          return (
            <button
              key={en}
              type="button"
              role="tab"
              aria-selected={engine === en}
              className={cx(s.engine, engine === en && s.engineOn)}
              onClick={() => {
                setEngine(en)
                setConfirmInstall(false)
                setChoice(agent.provider === en ? agent.model : '')
                setMsg(null)
              }}
            >
              <span className={cx(s.dot, s[`dot_${state === 'found' ? 'off' : state}`])} aria-hidden="true" />
              {engineLabel(en)}
              <span className={s.engineState}>
                {state === 'on'
                  ? t('activo')
                  : state === 'off'
                    ? t('apagado')
                    : state === 'missing'
                      ? t('no instalado')
                      : state === 'found'
                        ? t('{n} encontrado(s)', { n: st?.found?.length ?? 0 })
                        : '…'}
              </span>
            </button>
          )
        })}
      </div>

      {status?.bridge && (
        <p className={cx(q.muted, s.bridgeNote)} role="status">
          {!status.device
            ? t('Para usar modelos locales con tu cuenta de la nube, abre la app de kywai en tu ordenador y pulsa «Usar los modelos de este ordenador» en Modelos → Modelos locales.')
            : status.running
              ? t('{engine} corre en tu equipo «{device}». Solo le llegan las peticiones al modelo; los archivos se quedan aquí.', { engine: ENGINE_LABEL[engine], device: status.device })
              : t('{engine} no está encendido en «{device}»: ábrelo allí y pulsa ⟳.', { engine: ENGINE_LABEL[engine], device: status.device })}
        </p>
      )}
      {status?.bridge && !!clientBridge()?.installEngine && (!status.device || !engines?.some((e) => e.running && e.models.length > 0)) && (
        <div className={s.notice}>
          <span>{t('kywai lo prepara todo en este equipo: lo conecta, usa los modelos que ya tengas y, si no hay ninguno, te deja elegir el programa (Ollama, LM Studio, Colibri o AirLLM) con el que mejor encaja marcado. Solo te pregunta antes de instalar.')}</span>
          <button type="button" className={cx(u.btn, u.btnSm, u.btnPrimary)} onClick={() => void prepareAll()} disabled={!!busy || !!pulling || setupBusy}>
            {setupBusy ? <Loader2 size={13} className={s.spin} aria-hidden="true" /> : <Sparkles size={13} aria-hidden="true" />}
            {setupBusy ? t('Preparando…') : t('Prepararlo todo')}
          </button>
        </div>
      )}
      {status && !status.bridge && !status.installed && (
        <div className={s.notice}>
          <span>
            {ENGINE_LABEL[engine]} {t('no está instalado en este equipo.')}{' '}
            {engine === 'colibri'
              ? confirmInstall
                ? t('Descarga el motor y el modelo recomendado para este equipo (19 GB o más, puede tardar horas; si se corta, vuelve a pulsar y sigue). Pulsa otra vez para empezar.')
                : t('kywai lo instala con el modelo que mejor cabe en este equipo. También puedes escribir abajo la dirección de otro servidor compatible con OpenAI.')
              : engine === 'lmstudio'
                ? t('kywai lo instala y lo abre una vez para que prepare su servidor.')
                : t('kywai lo instala y lo deja en marcha.')}{' '}
            {engine === 'colibri' && (
              <button type="button" className={s.link} onClick={() => void api!.openExternal(COLIBRI_REPO)}>
                {t('Más información')} <ExternalLink size={11} aria-hidden="true" />
              </button>
            )}
          </span>
          <button type="button" className={cx(u.btn, u.btnSm, confirmInstall && u.btnPrimary)} onClick={() => void install()} disabled={!!busy}>
            {busy === 'install' ? <Loader2 size={13} className={s.spin} aria-hidden="true" /> : <Download size={13} aria-hidden="true" />}
            {busy === 'install' ? t('Instalando…') : confirmInstall ? t('Sí, instalar') : t('Instalar')}
          </button>
        </div>
      )}
      {busy === 'install' && installLine && (
        <p className={cx(q.muted, s.installLog)} role="status" aria-live="polite">
          {installLine}
        </p>
      )}
      {status?.installed && !status.running && (
        <div className={s.notice}>
          <span>
            {engine === 'lmstudio'
              ? t('El servidor local de LM Studio está apagado: el agente no puede trabajar hasta encenderlo.')
              : engine === 'colibri'
                ? status.canStart
                  ? t('Colibri está apagado. Al encenderlo carga el modelo desde el disco, que puede tardar unos minutos.')
                  : t('No responde ningún servidor en esa dirección: enciéndelo desde su propio programa.')
                : t('Ollama no está en ejecución: abre la aplicación de Ollama.')}
          </span>
          {(status.canStart || (status.bridge && engine === 'lmstudio' && !!clientBridge()?.startEngine)) && (
            <button type="button" className={cx(u.btn, u.btnSm)} onClick={() => void startServer()} disabled={!!busy}>
              {busy === 'start' ? <Loader2 size={13} className={s.spin} aria-hidden="true" /> : <Play size={13} aria-hidden="true" />}
              {t('Encender')}
            </button>
          )}
        </div>
      )}

      {hw && status && (status.installed || status.bridge) && (
        <HardwareAdvice
          hw={hw.hardware}
          device={hw.device}
          engine={engine}
          models={models}
          canPull={!!status.canPull && !pulling}
          busy={!!busy || !!pulling}
          onUse={pick}
          onPull={(id) => {
            setDownload(id)
            void startPull(id)
          }}
          onPick={(id) => {
            const have = hasModel(models, id)
            if (have) pick(have)
            else setDownload(id)
          }}
        />
      )}

      {status?.installed && (
        <div className={s.models} role="radiogroup" aria-label={t('Modelos de {engine}', { engine: ENGINE_LABEL[engine] })}>
          {models.length === 0 ? (
            <p className={q.muted}>
              {engine === 'lmstudio'
                ? t('No hay modelos descargados. Descárgalos desde la aplicación de LM Studio y pulsa ⟳.')
                : engine === 'colibri'
                  ? t('Colibri no tiene ningún modelo listo. Elige uno con «./start-here.sh --reconfigure» y pulsa ⟳.')
                  : status.bridge
                    ? t('No hay modelos descargados en tu equipo. Descarga el recomendado de arriba o usa «ollama pull» allí y pulsa ⟳.')
                    : t('No hay modelos descargados. Escribe uno abajo para descargarlo.')}
            </p>
          ) : (
            models.map((m) => {
              const isChoice = choice === m.id
              const isCurrent = current === m.id
              return (
                <button
                  key={m.id}
                  type="button"
                  role="radio"
                  aria-checked={isChoice}
                  className={cx(s.model, isChoice && s.modelOn)}
                  onClick={() => pick(m)}
                >
                  <span className={s.radio} aria-hidden="true">
                    {isChoice && <Check size={11} />}
                  </span>
                  <span className={s.modelText}>
                    <span className={s.modelName}>{m.label}</span>
                    <span className={s.modelMeta}>
                      {[m.params, m.quantization, m.sizeBytes ? fileSize(m.sizeBytes) : null].filter(Boolean).join(' · ') || m.id}
                    </span>
                  </span>
                  {isCurrent && <span className={s.badge}>{t('En uso')}</span>}
                </button>
              )
            })
          )}
        </div>
      )}

      {engine === 'ollama' && status?.canPull && (
        <div className={s.pull}>
          <label className={q.field}>
            <span>{t('Descargar modelo')}</span>
            <div className={s.pullRow}>
              <input
                className={q.input}
                list="ollama-suggestions"
                value={download}
                onChange={(e) => setDownload(e.target.value)}
                placeholder="qwen3:14b"
                disabled={!!pulling}
              />
              <datalist id="ollama-suggestions">
                {(hw ? adviseModel(hw.hardware).options.filter((o) => o.fit === 'recommended' || o.fit === 'fits').map((o) => o.model.id) : OLLAMA_SUGGESTIONS).map((x) => (
                  <option key={x} value={x} />
                ))}
              </datalist>
              {pulling ? (
                <button type="button" className={cx(u.btn, u.btnSm, u.btnGhost)} onClick={() => void api!.cancelLocalPull()}>
                  <X size={13} aria-hidden="true" /> {t('Cancelar')}
                </button>
              ) : (
                <button type="button" className={cx(u.btn, u.btnSm)} onClick={() => void startPull()} disabled={!download.trim() || !!busy}>
                  <Download size={13} aria-hidden="true" /> {t('Descargar')}
                </button>
              )}
            </div>
          </label>
          <p className={q.muted}>
            {status.bridge
              ? t('Se descarga en tu equipo. Desde aquí solo los modelos recomendados; otros, con «ollama pull» allí.')
              : t('Los modelos grandes razonan mejor pero necesitan más memoria de vídeo.')}
          </p>
        </div>
      )}

      {engine === 'colibri' && !status?.bridge && found.length > 0 && (
        <div className={s.found} role="group" aria-label={t('Servidores encontrados en este equipo')}>
          <span className={s.foundTitle}>
            <Server size={12} aria-hidden="true" /> {t('Encontrados en este equipo')}
          </span>
          {found.map((f) => {
            const inUse = f.url === colibriUrl
            return (
              <div key={f.url} className={s.foundRow}>
                <span className={s.modelText}>
                  <span className={s.modelName}>{f.name}</span>
                  <span className={s.modelMeta}>
                    {f.url.replace(/^https?:\/\//, '')} · {f.models.length === 1 ? f.models[0] : t('{n} modelos', { n: f.models.length })}
                  </span>
                </span>
                {inUse ? (
                  <span className={s.badge}>{t('En uso')}</span>
                ) : (
                  <button type="button" className={cx(u.btn, u.btnSm)} onClick={() => void useFound(f)} disabled={!!busy}>
                    {busy === 'use' ? <Loader2 size={13} className={s.spin} aria-hidden="true" /> : <Check size={13} aria-hidden="true" />} {t('Usar')}
                  </button>
                )}
              </div>
            )
          })}
        </div>
      )}

      {engine === 'colibri' && !status?.bridge && (
        <div className={s.pull}>
          <label className={q.field}>
            <span>{t('Dirección del servidor')}</span>
            <div className={s.pullRow}>
              <input
                className={q.input}
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="http://127.0.0.1:8000"
                spellCheck={false}
                autoCapitalize="off"
              />
              <button type="button" className={cx(u.btn, u.btnSm)} onClick={() => void saveUrl()} disabled={url.trim() === colibriUrl || !!busy}>
                {busy === 'url' ? <Loader2 size={13} className={s.spin} aria-hidden="true" /> : <Check size={13} aria-hidden="true" />} {t('Guardar')}
              </button>
            </div>
          </label>
          <p className={q.muted}>
            {t('Vacía: la de la instalación de Colibri. Sirve también para otro servidor compatible con OpenAI (llama.cpp, KoboldCpp, Jan, LocalAI, vLLM, MLX…): kywai busca solo los que están encendidos en este equipo. Colibri es lento con los modelos gigantes: en un equipo normal, mejor uno mediano como Qwen3.6-35B-A3B.')}
          </p>
        </div>
      )}

      {pull && pull.status !== 'done' && (
        <div className={s.progress} role="status" aria-live="polite">
          <div className={s.progressHead}>
            <span>
              {pull.status === 'error'
                ? t('No se pudo descargar {model}', { model: pull.model })
                : pull.status === 'cancelled'
                  ? t('Descarga de {model} cancelada', { model: pull.model })
                  : pull.status === 'verifying'
                    ? t('Verificando {model}…', { model: pull.model })
                    : t('Descargando {model}…', { model: pull.model })}
            </span>
            {pct != null && pulling && <span className={s.pct}>{Math.round(pct)}%</span>}
          </div>
          {pulling && (
            <div className={cx(u.track, u.trackThin, u.trackMarca)}>
              <span className={cx(u.fill, u.fillMarca)} style={{ '--pct': `${pct ?? 3}%` } as CSSProperties} />
            </div>
          )}
          {pull.total && pulling ? (
            <span className={q.muted}>
              {fileSize(pull.completed ?? 0)} {t('de')} {fileSize(pull.total)}
            </span>
          ) : null}
          {pull.status === 'error' && pull.message && <span className={cx(q.formMsg, q.formError)}>{pull.message}</span>}
        </div>
      )}

      {status?.installed && models.length > 0 && (
        <>
          <label className={q.field}>
            <span>{t('Nombre del agente')}</span>
            <input className={q.input} value={name} maxLength={24} onChange={(e) => setName(e.target.value)} placeholder={agent.name} />
          </label>
          <div className={q.budgetActions}>
            <button type="button" className={cx(u.btn, u.btnSm, u.btnPrimary)} onClick={() => void save()} disabled={!dirty || !!busy}>
              {busy === 'save' ? t('Guardando…') : t('Usar este modelo')}
            </button>
          </div>
        </>
      )}

      <div className={s.limit}>
        <div>
          <span className={s.limitTitle}>{t('Sin límite de uso')}</span>
          <span className={q.muted}>{unlimited ? t('Corre en tu PC: no gasta cuota.') : t('Puedes fijar un presupuesto abajo.')}</span>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={unlimited}
          aria-label={t('Sin límite de uso')}
          className={s.switchBtn}
          onClick={() => void toggleUnlimited()}
          disabled={!!busy}
        >
          <span className={cx(u.switch, unlimited && u.switchOn)} style={{ ['--sw' as string]: 'var(--c-qwen)' }} />
        </button>
      </div>

      {msg && (
        <p className={cx(q.formMsg, msg.tone === 'error' && q.formError)} role="status">
          {msg.text}
        </p>
      )}
    </section>
  )
}
