import { useCallback, useEffect, useMemo, useState, type CSSProperties, type FormEvent } from 'react'
import { Check, Cpu, Download, Gauge, HardDrive, Laptop, LoaderCircle, RefreshCw, Search, X } from 'lucide-react'
import type { LocalEngine, LocalEngineStatus, LocalModel } from '@shared/types'
import { LOCAL_ENGINES, LOCAL_ENGINE_LABEL, isLocalEngine } from '@shared/localEngines'
import { adviseModel, fitOfModel, hardwareSummary, localAgentName, modelLabelOf, type HardwareInfo, type ModelFit } from '@shared/modelAdvisor'
import type { ModelSpeed } from '@shared/modelSpeed'
import type { FoundModel } from '@shared/modelSearch'
import { api, enEsteEquipo } from '@/lib/api'
import { locale, t } from '@/lib/i18n'
import { mirarModelosEquipo, ponerModelosEquipo, puedePrestar, type ModelosEquipo } from '@/lib/modelosEquipo'
import { applyConfig, useCowork } from '@/store/cowork'
import { cx, errorText } from '../common/util'
import u from '../common/ui.module.css'
import s from './Modelos.module.css'

type Hw = { hardware: HardwareInfo; device?: string; freeRamGB?: number; speeds?: Record<string, ModelSpeed> }

const FIT: Record<ModelFit, { label: string; tone: 'good' | 'warn' | 'bad' }> = {
  recommended: { label: t('Recomendado'), tone: 'good' },
  fits: { label: t('Va bien'), tone: 'good' },
  slow: { label: t('Lento aquí'), tone: 'warn' },
  tooBig: { label: t('No cabe'), tone: 'bad' },
  noDisk: { label: t('Sin espacio'), tone: 'bad' }
}
const FIT_ORDER: ModelFit[] = ['recommended', 'fits', 'slow', 'tooBig', 'noDisk']

const gb = (n: number): string => `${n.toLocaleString(locale(), { maximumFractionDigits: 1 })} GB`
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
const same = (have: string, id: string): boolean => have === id || have === `${id}:latest`

const whole = (n: number): string => (n < 10 ? n : Math.round(n)).toLocaleString(locale(), { maximumFractionDigits: 1 })

/** «Escribe ~40 y lee ~900 tokens por segundo»: lo calculado lleva «~»; lo medido en el equipo, no. */
function speedText(sp: ModelSpeed, measured: boolean): string {
  const a = measured ? '' : '~'
  return t('Escribe {write} y lee {read} tokens/s', { write: a + whole(sp.write), read: a + whole(sp.read) })
}

/**
 * En kywai Cloud dentro de la app: encender o apagar que tu espacio use los modelos de este ordenador. Apagado de
 * fábrica: con la nube abierta, kywai no usa nada de tu PC si no lo pides tú.
 */
function EsteOrdenador({ estado, ocupado, onChange }: { estado: ModelosEquipo | null; ocupado: boolean; onChange: (on: boolean) => void }) {
  const on = !!estado?.on
  return (
    <div className={cx(s.panel, s.lend)}>
      <Laptop size={18} aria-hidden="true" />
      <span className={s.rowText}>
        <strong>{on ? t('Usando los modelos de {name}', { name: estado?.equipo ?? '' }) : t('Usa los modelos locales de este ordenador')}</strong>
        <span className={s.sub}>
          {on
            ? t('El modelo local corre aquí; tus demás agentes siguen en la nube. Si cierras kywai, se para.')
            : t('kywai mira qué ordenador es y te recomienda el mejor modelo para él. Usará su memoria y su tarjeta gráfica; tus demás agentes siguen en la nube.')}
        </span>
        {estado?.error && !ocupado && <span className={s.bad}>{estado.error}</span>}
      </span>
      <button type="button" className={cx(u.btn, on ? u.btnSm : u.btnPrimary)} disabled={ocupado} onClick={() => onChange(!on)}>
        {ocupado && <LoaderCircle size={14} className={u.spin} aria-hidden="true" />}
        {ocupado ? t('Conectando…') : on ? t('Dejar de usarlos') : t('Usar los modelos de este ordenador')}
      </button>
    </div>
  )
}

/** Tu equipo: su memoria, lo ocupado y lo que kywai calcula que puede usar un modelo. */
function Equipo({ hw }: { hw: Hw }) {
  const h = hw.hardware
  const advice = useMemo(() => adviseModel(h), [h])
  const onCard = advice.runsOn === 'gpu'
  const total = onCard ? (h.gpu?.vramGB ?? h.ramGB) : h.ramGB
  // Lo ocupado solo se sabe de la RAM de este equipo; de la tarjeta gráfica y del equipo que presta, no.
  const used = !onCard && hw.freeRamGB !== undefined ? Math.max(0, h.ramGB - hw.freeRamGB) : null
  return (
    <div className={s.panel}>
      <div className={s.pcHead}>
        <Cpu size={18} aria-hidden="true" />
        <span className={s.cardName}>
          <strong>{hw.device ?? t('Este equipo')}</strong>
          <span className={s.sub}>{[h.cpu, hardwareSummary(h, t)].filter(Boolean).join(' · ')}</span>
        </span>
        <span className={s.pcBig}>
          <strong>{gb(advice.budgetGB)}</strong>
          <span className={s.sub}>{t('para modelos')}</span>
        </span>
      </div>
      <span className={cx(u.track, s.pcBar)}>
        <span className={u.fill} style={{ '--pct': `${used === null ? (advice.budgetGB / total) * 100 : (used / total) * 100}%`, '--bar': used === null ? 'var(--cyan)' : 'var(--text-3)' } as CSSProperties} />
      </span>
      <p className={s.sub}>
        {used !== null && hw.freeRamGB !== undefined
          ? t('Ahora mismo: {used} ocupados por tus programas y {free} libres.', { used: gb(used), free: gb(hw.freeRamGB) })
          : onCard
            ? t('De los {n} de tu tarjeta gráfica.', { n: gb(total) })
            : t('De los {n} de memoria del equipo.', { n: gb(total) })}{' '}
        {onCard ? t('Correrá en la tarjeta gráfica: rápido.') : advice.runsOn === 'apple' ? t('Correrá en la memoria unificada del chip: rápido.') : t('Sin tarjeta gráfica compatible, correrá en el procesador: más lento.')}
      </p>
    </div>
  )
}

/** Un modelo para bajar: qué es, lo que ocupa frente a lo que aguanta el equipo y su botón. */
function GetRow({ name, tag, note, detail, needGB, sizeGB, budget, scale, fit, have, busy, onGet }: {
  name: string
  tag?: string
  note: string
  /** Inteligencia y velocidad calculadas para este equipo. */
  detail?: string
  needGB?: number
  sizeGB?: number
  budget: number
  scale: number
  fit?: ModelFit
  have: boolean
  busy: boolean
  onGet: () => void
}) {
  const f = fit ? FIT[fit] : null
  return (
    <li className={s.row}>
      <span className={s.rowText}>
        <strong>
          {name} {tag && <span className={s.tag}>{tag}</span>}
        </strong>
        <span className={s.sub}>{note}</span>
        {detail && <span className={cx(s.sub, s.nums)}>{detail}</span>}
      </span>
      <span className={s.size}>
        {needGB !== undefined && (
          <span className={s.sizeBar} title={t('Necesita unos {need}; tu equipo puede dar {budget}.', { need: gb(needGB), budget: gb(budget) })}>
            <span className={cx(s.sizeFill, f && s[`fill_${f.tone}`])} style={{ width: `${Math.min(100, (needGB / scale) * 100)}%` }} />
            <span className={s.sizeMark} style={{ left: `${Math.min(100, (budget / scale) * 100)}%` }} />
          </span>
        )}
        <span className={s.sub}>{sizeGB === undefined ? t('Tamaño sin dato') : gb(sizeGB)}</span>
      </span>
      <span className={cx(s.fit, f && s[`fit_${f.tone}`])}>{f?.label ?? ''}</span>
      <span className={s.act}>
      {have ? (
        <span className={s.have}>
          <Check size={14} aria-hidden="true" /> {t('Lo tienes')}
        </span>
      ) : (
        <button type="button" className={cx(u.btn, u.btnSm, fit === 'recommended' && u.btnPrimary)} disabled={busy || fit === 'tooBig' || fit === 'noDisk'} onClick={onGet} aria-label={t('Descargar {name}', { name })}>
          <Download size={13} aria-hidden="true" /> {t('Descargar')}
        </button>
      )}
      </span>
    </li>
  )
}

export function LocalesTab() {
  const agent = useCowork((st) => st.config.agents.find((a) => a.enabled && !a.isSubagent && isLocalEngine(a.provider)))
  const pull = useCowork((st) => st.localPull)
  const setupLog = useCowork((st) => st.setupLog)
  const [engines, setEngines] = useState<LocalEngineStatus[] | null>(null)
  const [hw, setHw] = useState<Hw | null>(null)
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [query, setQuery] = useState('')
  const [found, setFound] = useState<FoundModel[] | null>(null)
  const [searching, setSearching] = useState(false)
  const lender = puedePrestar()
  const [lend, setLend] = useState<ModelosEquipo | null>(null)
  const [lending, setLending] = useState(false)

  const refresh = useCallback(async (): Promise<LocalEngineStatus[]> => {
    if (!api) return []
    setLoading(true)
    try {
      const [list, h] = await Promise.all([api.listLocalEngines(), api.localHardware().catch(() => null)])
      setEngines(list)
      setHw(h)
      return list
    } catch (e) {
      setMsg({ ok: false, text: errorText(e) })
      return []
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => {
    void refresh()
  }, [refresh])
  const cloud = !!engines?.some((e) => e.bridge)
  useEffect(() => {
    if (cloud && lender === 'si') void mirarModelosEquipo().then((r) => r && setLend(r))
  }, [cloud, lender])
  useEffect(() => {
    if (pull?.status !== 'done') return
    void refresh()
    // En la nube, el ordenador que presta tarda un momento en contar el modelo nuevo.
    const timer = window.setTimeout(() => void refresh(), 3000)
    return () => window.clearTimeout(timer)
  }, [pull?.status, refresh])

  const advice = useMemo(() => (hw ? adviseModel(hw.hardware) : null), [hw])
  const bridged = !!engines?.some((e) => e.bridge)
  const ollama = engines?.find((e) => e.engine === 'ollama')
  const mine = (engines ?? []).flatMap((e) => e.models.map((model) => ({ engine: e.engine, model })))
  const has = (id: string): boolean => !!ollama?.models.some((m) => same(m.id, id))
  const pulling = pull?.status === 'starting' || pull?.status === 'downloading' || pull?.status === 'verifying'
  const pullPct = pull?.total ? Math.min(100, ((pull.completed ?? 0) / pull.total) * 100) : null
  const canInstall = enEsteEquipo && !bridged
  // Sin Ollama y sin poder instalarlo desde aquí (navegador, móvil o la nube sin tu equipo) no se puede bajar nada.
  // En la nube, Ollama se instala y se enciende en el ordenador que presta sus modelos.
  const lent = bridged && !!hw && !!api?.prepareLocalDevice
  const canGet = !!ollama && (ollama.canPull || canInstall || lent)
  const scale = Math.max(advice?.budgetGB ?? 1, ...(advice?.options ?? []).map((o) => o.model.needGB)) * 1.05

  const run = async (id: string, fn: () => Promise<void>): Promise<void> => {
    if (!api || busy) return
    setBusy(id)
    setMsg(null)
    try {
      await fn()
    } catch (e) {
      setMsg({ ok: false, text: errorText(e) })
    } finally {
      setBusy(null)
    }
  }

  /** Enciende o apaga los modelos de este ordenador y espera a que el espacio lo note. */
  async function changeLend(on: boolean): Promise<void> {
    if (lending) return
    setLending(true)
    setMsg(null)
    try {
      const r = await ponerModelosEquipo(on)
      if (!r) throw new Error(t('La app de este ordenador no contestó. Ciérrala, ábrela y vuelve a probar.'))
      setLend(r)
      if (r.on !== on) return
      for (let i = 0; i < 12; i++) {
        const seen = (await refresh()).some((e) => !!e.device)
        if (seen === on) break
        await sleep(1500)
      }
      const after = await mirarModelosEquipo()
      if (after) setLend(after)
    } catch (e) {
      setMsg({ ok: false, text: errorText(e) })
    } finally {
      setLending(false)
    }
  }

  const measure = (id: string): Promise<void> =>
    run(id, async () => {
      const speed = await api!.measureLocalModel!('ollama', id)
      setHw((h) => (h ? { ...h, speeds: { ...h.speeds, [id]: speed } } : h))
    })

  /** El agente «Modelo local» del equipo; si no hay ninguno, se añade solo. */
  async function localAgent(): Promise<{ id: string; isNew: boolean }> {
    if (agent) return { id: agent.id, isNew: false }
    const before = new Set(useCowork.getState().config.agents.map((a) => a.id))
    const cfg = await api!.addAgent({ presetId: 'qwen' })
    applyConfig(cfg)
    const added = cfg.agents.find((a) => !before.has(a.id))
    if (!added) throw new Error(t('Error desconocido'))
    return { id: added.id, isNew: true }
  }

  async function installEngine(engine: LocalEngine): Promise<void> {
    const r = await api!.setupInstall(engine)
    if (!r.ok) throw new Error(r.message)
  }

  /** Enciende (e instala si falta) Ollama y espera a que conteste. */
  async function ollamaReady(): Promise<void> {
    if (ollama?.running) return
    if (lent) {
      await api!.prepareLocalDevice!('ollama')
      await refresh()
      return
    }
    if (!ollama?.installed) await installEngine('ollama')
    for (let i = 0; i < 10; i++) {
      if ((await refresh()).find((e) => e.engine === 'ollama')?.running) return
      await sleep(3000)
    }
    throw new Error(t('Ollama está instalado, pero aún no responde: ábrelo en tu equipo y vuelve a probar.'))
  }

  const get = (id: string): Promise<void> =>
    run(id, async () => {
      await ollamaReady()
      const target = await localAgent()
      // Si ya tenías un modelo en marcha, no se cambia por su cuenta: al bajar, sale arriba con su botón «Usar».
      const keep = !target.isNew && !!agent?.model && mine.some((x) => x.engine === agent.provider && x.model.id === agent.model)
      await api!.pullLocalModel(id, keep ? undefined : target.id)
    })

  const use = (engine: LocalEngine, m: LocalModel): Promise<void> =>
    run(m.id, async () => {
      const target = await localAgent()
      const label = modelLabelOf(m.id)
      await api!.setLocalAgent({ agentId: target.id, engine, model: m.id, modelLabel: (label === m.id ? localAgentName(m.id) : label).slice(0, 24) })
      setMsg({ ok: true, text: t('Listo: tu agente local usa {model} de {engine}.', { model: m.label, engine: LOCAL_ENGINE_LABEL[engine] }) })
    })

  async function search(e: FormEvent): Promise<void> {
    e.preventDefault()
    if (!api?.searchLocalModels || !query.trim() || searching) return
    setSearching(true)
    setMsg(null)
    try {
      setFound(await api.searchLocalModels(query.trim()))
    } catch (err) {
      setMsg({ ok: false, text: errorText(err) })
    } finally {
      setSearching(false)
    }
  }

  const fitOf = (m: FoundModel): ModelFit | undefined => {
    if (!advice || !hw || m.needGB === undefined || m.sizeGB === undefined) return undefined
    if (hw.hardware.freeDiskGB !== undefined && m.sizeGB + 2 > hw.hardware.freeDiskGB) return 'noDisk'
    if (m.needGB > advice.budgetGB) return 'tooBig'
    return advice.runsOn === 'cpu' && m.needGB > 8 ? 'slow' : 'fits'
  }

  if (!engines) {
    return (
      <p className={s.loading} role="status">
        <LoaderCircle size={15} className={u.spin} aria-hidden="true" /> {t('Mirando tu equipo…')}
      </p>
    )
  }
  const options = [...(advice?.options ?? [])].sort((a, b) => FIT_ORDER.indexOf(a.fit) - FIT_ORDER.indexOf(b.fit) || b.model.smart - a.model.smart)
  const missing = bridged ? [] : LOCAL_ENGINES.filter((en) => en !== 'colibri' && !engines.find((e) => e.engine === en)?.installed)

  return (
    <>
      <section className={s.section} aria-labelledby="modelos-equipo">
        <div className={s.sectionHead}>
          <h3 id="modelos-equipo">{t('Tu equipo')}</h3>
        </div>
        {hw ? (
          <Equipo hw={hw} />
        ) : lender === 'si' ? null : (
          <p className={s.sub}>
            {lender === 'vieja'
              ? t('Para usar los modelos locales de este ordenador con tu cuenta de la nube, actualiza la app de kywai y vuelve aquí.')
              : t('Para usar modelos locales con tu cuenta de la nube, abre la app de kywai en tu ordenador y pulsa «Usar los modelos de este ordenador» en Modelos → Modelos locales.')}
          </p>
        )}
        {bridged && lender === 'si' && <EsteOrdenador estado={lend} ocupado={lending} onChange={(on) => void changeLend(on)} />}
      </section>

      {(pulling || busy || msg) && (
        <div className={cx(s.notice, msg && !msg.ok && s.noticeBad)} role={msg && !msg.ok ? 'alert' : 'status'}>
          {pulling ? (
            <>
              <span className={s.noticeText}>
                {pull?.status === 'verifying' ? t('Comprobando {model}…', { model: modelLabelOf(pull.model) }) : t('Descargando {model}…', { model: modelLabelOf(pull?.model ?? '') })}
                {pullPct !== null && ` ${Math.round(pullPct)} %`}
              </span>
              <span className={u.track}>{pullPct === null ? <span className={u.shimmer} /> : <span className={u.fill} style={{ '--pct': `${pullPct}%`, '--bar': 'var(--cyan)' } as CSSProperties} />}</span>
              <button type="button" className={cx(u.btn, u.btnSm, u.btnGhost)} onClick={() => void api?.cancelLocalPull()}>
                <X size={13} aria-hidden="true" /> {t('Cancelar')}
              </button>
            </>
          ) : busy ? (
            <span className={s.noticeText}>
              <LoaderCircle size={14} className={u.spin} aria-hidden="true" /> {setupLog.at(-1)?.line && busy.length ? setupLog.at(-1)?.line : t('Preparándolo…')}
            </span>
          ) : (
            <span className={s.noticeText}>{msg?.text}</span>
          )}
        </div>
      )}
      {!pulling && pull?.status === 'error' && (
        <p className={s.bad} role="alert">
          {t('No se pudo descargar {model}: {why}', { model: modelLabelOf(pull.model), why: pull.message ?? '' })}
        </p>
      )}

      <section className={s.section} aria-labelledby="modelos-tuyos">
        <div className={s.sectionHead}>
          <h3 id="modelos-tuyos">{t('Tus modelos')}</h3>
          <button type="button" className={cx(u.iconBtn, u.iconBtnSm, s.push)} aria-label={t('Volver a comprobar')} title={t('Volver a comprobar')} disabled={loading} onClick={() => void refresh()}>
            <RefreshCw size={14} className={loading ? u.spin : undefined} />
          </button>
        </div>
        <ul className={s.rows}>
          {mine.map(({ engine, model }) => {
            const on = agent?.provider === engine && agent.model === model.id
            const fit = hw ? fitOfModel(model.id, hw.hardware) : null
            const speed = hw?.speeds?.[model.id]
            return (
              <li key={`${engine}:${model.id}`} className={s.row}>
                <span className={s.rowText}>
                  <strong>{modelLabelOf(model.id) === model.id ? model.label : modelLabelOf(model.id)}</strong>
                  <span className={s.sub}>{[LOCAL_ENGINE_LABEL[engine], model.params, model.quantization, model.sizeBytes ? gb(model.sizeBytes / 1e9) : null].filter(Boolean).join(' · ')}</span>
                  {speed && <span className={cx(s.sub, s.nums)}>{t('{speed}, medido aquí', { speed: speedText(speed, true) })}</span>}
                </span>
                {engine === 'ollama' && api?.measureLocalModel && (
                  <button type="button" className={cx(u.btn, u.btnSm, u.btnGhost)} disabled={!!busy || pulling} title={t('Mide a qué velocidad lee y escribe en tu equipo (tarda hasta un par de minutos)')} onClick={() => void measure(model.id)} aria-label={t('Medir la velocidad de {name}', { name: model.label })}>
                    <Gauge size={13} aria-hidden="true" /> {t('Medir')}
                  </button>
                )}
                <span className={cx(s.fit, fit && s[`fit_${FIT[fit].tone}`])}>{fit ? FIT[fit].label : ''}</span>
                <span className={s.act}>
                {on ? (
                  <span className={s.have}>
                    <Check size={14} aria-hidden="true" /> {t('En uso')}
                  </span>
                ) : (
                  <button type="button" className={cx(u.btn, u.btnSm)} disabled={!!busy} onClick={() => void use(engine, model)} aria-label={t('Usar {name}', { name: model.label })}>
                    {t('Usar')}
                  </button>
                )}
                </span>
              </li>
            )
          })}
          {mine.length === 0 && (
            <li className={u.empty}>
              <span className={u.emptyIcon} aria-hidden="true">
                <HardDrive size={20} />
              </span>
              <span className={u.emptyTitle}>{t('Aún no tienes modelos')}</span>
              <span className={u.emptyText}>{canGet ? t('Descarga el recomendado de abajo: kywai lo deja listo y trabaja sin internet ni cuotas.') : t('Aquí saldrán los que tengas en Ollama, LM Studio o Colibri.')}</span>
            </li>
          )}
          {missing.map((en) => (
            <li key={en} className={cx(s.row, s.rowDim)}>
              <span className={s.rowText}>
                <strong>{LOCAL_ENGINE_LABEL[en]}</strong>
                <span className={s.sub}>{t('No está instalado')}</span>
              </span>
              {canInstall && (
                <button
                  type="button"
                  className={cx(u.btn, u.btnSm, u.btnGhost)}
                  disabled={!!busy}
                  onClick={() =>
                    void run(en, async () => {
                      await installEngine(en)
                      await refresh()
                    })
                  }
                >
                  {t('Instalar')}
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>

      {advice && (
        <section className={s.section} aria-labelledby="modelos-bajar">
          <div className={s.sectionHead}>
            <h3 id="modelos-bajar">{found ? t('Encontrados en Hugging Face') : t('Recomendados para tu equipo')}</h3>
            {!bridged && canGet && api?.searchLocalModels && (
              <form className={cx(s.search, s.push)} role="search" onSubmit={(e) => void search(e)}>
                <Search size={14} aria-hidden="true" />
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('Buscar otro en Hugging Face')} aria-label={t('Buscar otro en Hugging Face')} />
                {searching ? (
                  <LoaderCircle size={14} className={u.spin} aria-hidden="true" />
                ) : found ? (
                  <button
                    type="button"
                    className={s.clear}
                    aria-label={t('Volver a los recomendados')}
                    title={t('Volver a los recomendados')}
                    onClick={() => {
                      setFound(null)
                      setQuery('')
                    }}
                  >
                    <X size={14} />
                  </button>
                ) : null}
              </form>
            )}
          </div>
          {!advice.recommended && !found && <p className={s.sub}>{t('Este equipo no tiene memoria suficiente para un modelo local que trabaje bien: mejor un agente en la nube.')}</p>}
          {found?.length === 0 && <p className={s.sub}>{t('No salió ninguno con ese nombre. Prueba con otro, por ejemplo «qwen» o «gemma».')}</p>}
          <ul className={s.rows}>
            {found
              ? found.map((m) => (
                  <GetRow key={m.id} name={m.name} note={t('{owner} · {n} descargas', { owner: m.owner, n: m.downloads.toLocaleString(locale()) })} needGB={m.needGB} sizeGB={m.sizeGB} budget={advice.budgetGB} scale={Math.max(advice.budgetGB * 1.6, 1)} fit={fitOf(m)} have={has(m.id)} busy={!!busy || pulling || !canGet} onGet={() => void get(m.id)} />
                ))
              : options.map(({ model, fit, speed }) => (
                  <GetRow key={model.id} name={model.label ?? localAgentName(model.id)} tag={model.pick ? t(model.pick) : undefined} note={t(model.note)} detail={[t('Inteligencia {n} de 100', { n: model.smart }), speed && fit !== 'tooBig' ? speedText(speed, false) : ''].filter(Boolean).join(' · ')} needGB={model.needGB} sizeGB={model.downloadGB} budget={advice.budgetGB} scale={scale} fit={fit} have={has(model.id)} busy={!!busy || pulling || !canGet} onGet={() => void get(model.id)} />
                ))}
          </ul>
          <p className={s.sub}>{canGet ? t('La raya marca lo que aguanta tu equipo. La inteligencia es una nota de kywai para comparar estos modelos y la velocidad, un cálculo aproximado: «Medir» da la real. Se descargan con Ollama; si no lo tienes, kywai lo instala.') : t('Para descargar uno, abre la app de kywai en el equipo donde va a correr.')}</p>
        </section>
      )}
    </>
  )
}
