import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, CircleCheck, Download, ExternalLink, LayoutGrid, LoaderCircle, RefreshCw, Sparkles, X } from 'lucide-react'
import type { AgentCheckResult, AgentConfig, KywaiAgentInfo, SetupTool, SetupToolId } from '@shared/types'
import { DEFAULT_AGENTS } from '@shared/defaults'
import { catalogEntry } from '@shared/agentCatalog'
import { programsFor, programToolOf } from '@shared/setupTool'
import { useCowork, applyConfig } from '@/store/cowork'
import { api, isWeb } from '@/lib/api'
import { agentLogo } from '@/lib/agentLogo'
import { RobotAvatar } from '@/lib/RobotAvatar'
import { plushImage } from '@/lib/plush'
import { LANGS, lang, setLang, t, type Lang } from '@/lib/i18n'
import { cx, errorText } from '../common/util'
import { AddAgent } from './AddAgent'
import { ConfigureAgent } from './ConfigureAgent'
import u from '../common/ui.module.css'
import s from './FirstAgent.module.css'
import { toBody } from '../common/toBody'

// «Tu primer agente»: lo que ve una instalación nueva de la app de escritorio. Empieza sin equipo y lleva de uno en
// uno hasta que el primer agente responde de verdad: idioma → elegir agente → instalar su programa → conectarlo y
// probarlo → listo. Nada viene elegido ni sale como recomendado (25 nov 2026: Hermes con OmniRoute dejó de serlo; es
// una opción más). Desde el 29 nov 2026 (orden del equipo) el Agente kywai ya viene puesto: para quien no sabe de
// ordenadores, elegir y configurar agentes es lo más difícil, así que no se le ofrece elegir. Solo enlaza su cuenta
// kywai (gratis; sin claves ni suscripciones) y se prueba solo: idioma → enlazar la cuenta → listo. Los demás agentes se
// añaden cuando quiera, desde ⚙ → Configurar agentes, y «Prefiero empezar con otro agente» abre la lista de siempre.
// Quien ya usaba kywai no lo ve:
// «Configurar agentes» del menú ⚙ abre el asistente de siempre (SetupWizard).
// Desde el 2 dic 2026 (el equipo) sigue después: conectar de una vez los demás agentes que use («Tus agentes»). La
// entrevista del negocio y el equipo de especialistas se quitaron el 15 dic 2026 (kywai es para desarrolladores; están
// guardados en el repositorio kywai-marketing).

type Step = 'welcome' | 'choose' | 'install' | 'connect' | 'more' | 'done'
const ORDER: Step[] = ['welcome', 'choose', 'install', 'connect', 'more', 'done']
/** Con el Agente kywai ya puesto no hay nada que elegir ni instalar para el primero. */
const KYWAI_ORDER: Step[] = ['welcome', 'connect', 'more', 'done']

/** Al cambiar de idioma la ventana se recarga: así se vuelve al paso de elegir agente y no a la bienvenida. */
const RESUME_KEY = 'kywai.primerAgente.paso'

/** El que ya viene puesto: el modelo propio de kywai (sin claves ni suscripciones). */
const KYWAI_FIRST = 'kywai'

/** Los que salen en la lista (el resto, en «Ver todos los agentes»), todos al mismo nivel. */
const CHOICES: Array<{ id: string; title: string; how: string }> = [
  { id: 'claude', title: 'Claude', how: 'Con tu suscripción de Claude (Pro o Max).' },
  { id: 'codex', title: 'Codex', how: 'Con tu cuenta de ChatGPT.' },
  { id: 'gemini', title: 'Gemini', how: 'Con una clave gratis de Google AI Studio.' },
  { id: 'hermes', title: 'Hermes', how: 'Coordina a los demás. Con tu cuenta de Nous, gratis con OpenRouter o con OmniRoute.' }
]

/** ¿Es la primera vez? Una instalación de escritorio sin terminar el asistente y sin ningún agente. */
export function isFirstRun(st: { hasBackend: boolean; configLoaded: boolean; setupOpen: boolean; config: { setupDone?: boolean; agents: AgentConfig[] } }): boolean {
  return !isWeb && st.hasBackend && st.configLoaded && !st.config.setupDone && !st.setupOpen && !st.config.agents.some((a) => !a.isSubagent)
}

function resumeStep(): Step {
  try {
    const saved = sessionStorage.getItem(RESUME_KEY)
    sessionStorage.removeItem(RESUME_KEY)
    if (saved === 'choose') return 'choose'
  } catch {
    /* sin almacenamiento */
  }
  return 'welcome'
}

function Face({ id, size = 36 }: { id: string; size?: number }) {
  const logo = agentLogo(id)
  const def = DEFAULT_AGENTS.find((a) => a.id === id)
  if (logo) return <img className={s.logo} src={logo} alt="" width={size} height={size} />
  return def ? <RobotAvatar agent={def} size={size} /> : <Sparkles size={size * 0.6} aria-hidden="true" />
}

export function FirstAgent() {
  const agents = useCowork((st) => st.config.agents)
  const [hidden, setHidden] = useState(false)
  const [step, setStep] = useState<Step>(resumeStep)
  const [choice, setChoice] = useState<string | null>(null)
  const [agentId, setAgentId] = useState<string | null>(null)
  const [catalog, setCatalog] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [tools, setTools] = useState<SetupTool[] | null>(null)
  const [installing, setInstalling] = useState<SetupToolId | null>(null)
  const [answer, setAnswer] = useState<string | null>(null)
  // El Agente kywai viene puesto si el portal dice que se puede usar (con la cuenta kywai, aún sin enlazar). Hasta que
  // el portal contesta (`kywaiLoaded`) no se sabe qué bienvenida enseñar; si contesta que no, la de siempre.
  const [kywai, setKywai] = useState<KywaiAgentInfo | null>(null)
  const [kywaiLoaded, setKywaiLoaded] = useState(false)
  const [own, setOwn] = useState(false)
  // «Tus agentes»: los que marca para conectar a la vez; luego se conectan uno tras otro (pos = cuál; -1 = el primero).
  const [picks, setPicks] = useState<string[]>([])
  const [queue, setQueue] = useState<string[]>([])
  const [extra, setExtra] = useState<string[]>([])
  const [pos, setPos] = useState(-1)
  /** La cola cuya instalación ya se lanzó sola (una vez por cola). */
  const autoTried = useRef<string[] | null>(null)
  const [firstKywai, setFirstKywai] = useState(false)
  const kywaiMode = !own && (kywai?.available === true || kywai?.needsLink === true)

  useEffect(() => {
    let alive = true
    void (api?.getKywaiAgent?.() ?? Promise.resolve(null))
      .catch(() => null)
      .then((info) => {
        if (!alive) return
        setKywai(info ?? null)
        setKywaiLoaded(true)
      })
    return () => {
      alive = false
    }
  }, [])

  const agent = agents.find((a) => a.id === agentId)
  const program = agent ? programToolOf(agent) : null

  // Lo que hay que instalar: el programa del agente y lo que necesite antes (Node.js, Python).
  const needed = useMemo(() => (tools && program ? programsFor(tools, [program]) : []), [tools, program])
  const allInstalled = !!tools && needed.every((tool) => tool.installed)
  // «Conectar N agentes»: los programas de todos se instalan de una vez, no uno en cada parada.
  const batch = useMemo(() => {
    if (!tools || queue.length < 2) return needed
    const all = queue.map((id) => agents.find((x) => x.id === id)).map((x) => (x ? programToolOf(x) : null))
    return programsFor(tools, all.filter((x) => x !== null))
  }, [tools, queue, agents, needed])

  const detect = useCallback(async () => {
    if (!api) return
    setError(null)
    try {
      setTools(await api.setupDetect())
    } catch (e) {
      setError(errorText(e))
    }
  }, [])

  useEffect(() => {
    if (step === 'install') void detect()
  }, [step, detect])

  // Sin programa que instalar (modelos locales), o ya instalado al llegar: se pasa directo a conectarlo.
  useEffect(() => {
    if (step === 'install' && agent && !program) setStep('connect')
  }, [step, agent, program])

  // En la cola no hace falta otro clic: ya se pidió conectarlos a todos. Se intenta una vez; si algo falla, queda el botón.
  useEffect(() => {
    if (step !== 'install' || pos < 0 || !tools || installing) return
    const first = autoTried.current !== queue
    autoTried.current = queue
    if (first && batch.some((tool) => !tool.installed && tool.canInstall)) void installAll()
    else if (allInstalled) setStep('connect')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, pos, tools, installing, allInstalled, batch, queue])

  const onChecked = useCallback((r: AgentCheckResult) => {
    if (r.ok) setAnswer(r.reply ?? '')
  }, [])

  /** Terminado el agente de ahora: el siguiente de la cola, o el final; el primero lleva a «Tus agentes». */
  const afterConnect = useCallback(() => {
    setAnswer(null)
    setError(null)
    if (pos < 0) {
      setStep('more')
      return
    }
    if (pos + 1 < queue.length) {
      setPos(pos + 1)
      setAgentId(queue[pos + 1])
      setTools(null)
      setStep('install')
      return
    }
    setStep('done')
  }, [pos, queue])

  if (!api) return null

  if (hidden) {
    return (
      <button type="button" className={s.reopen} onClick={() => setHidden(false)}>
        <Sparkles size={15} aria-hidden="true" />
        {t('Conecta tu primer agente')}
      </button>
    )
  }

  async function chooseLang(id: Lang): Promise<void> {
    if (id === lang()) return
    try {
      sessionStorage.setItem(RESUME_KEY, 'choose')
    } catch {
      /* sin almacenamiento: vuelve a la bienvenida */
    }
    await setLang(id, (next) => api?.setLanguage(next) ?? Promise.resolve())
  }

  async function addChosen(): Promise<void> {
    const a = api
    if (!a || !choice || busy) return
    // Ya añadido (volvió atrás y eligió el mismo): sigue con él.
    if (agent && (agent.cli?.presetId ?? agent.id) === choice) {
      setStep('install')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const before = new Set(agents.map((x) => x.id))
      const cfg = await a.addAgent({ presetId: choice })
      applyConfig(cfg)
      const created = cfg.agents.find((x) => !before.has(x.id))
      setAgentId(created?.id ?? choice)
      setAnswer(null)
      setStep('install')
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  /** «Empezar»: el Agente kywai entra en el equipo y pasa directo a enlazar la cuenta (no instala ningún programa). */
  async function startKywai(): Promise<void> {
    const a = api
    if (!a || busy) return
    setFirstKywai(true)
    const have = agents.find((x) => x.provider === 'kywai')
    if (have) {
      setAgentId(have.id)
      setStep('connect')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const before = new Set(agents.map((x) => x.id))
      const cfg = await a.addAgent({ presetId: KYWAI_FIRST })
      applyConfig(cfg)
      setAgentId(cfg.agents.find((x) => !before.has(x.id))?.id ?? KYWAI_FIRST)
      setAnswer(null)
      setStep('connect')
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  /** «Conectar N agentes»: entran todos a la vez en el equipo y se conectan uno tras otro. */
  async function connectMore(): Promise<void> {
    const a = api
    if (!a || busy) return
    if (!picks.length && !extra.length) {
      setStep('done')
      return
    }
    setBusy(true)
    setError(null)
    const ids: string[] = [...extra]
    try {
      for (const presetId of picks) {
        const before = new Set(useCowork.getState().config.agents.map((x) => x.id))
        const cfg = await a.addAgent({ presetId })
        applyConfig(cfg)
        const id = cfg.agents.find((x) => !before.has(x.id))?.id
        if (id) ids.push(id)
      }
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
    if (!ids.length) return
    setQueue(ids)
    setPos(0)
    setAgentId(ids[0])
    setAnswer(null)
    setTools(null)
    setStep('install')
  }

  async function installAll(): Promise<void> {
    const a = api
    if (!a) return
    setError(null)
    // Si uno falla, los demás siguen: solo se saltan los que dependían de él.
    const failed = new Set<string>()
    const missing: string[] = []
    for (const tool of batch) {
      if (tool.installed || !tool.canInstall) continue
      if (tool.needs && failed.has(tool.needs)) {
        failed.add(tool.id)
        continue
      }
      setInstalling(tool.id)
      try {
        const r = await a.setupInstall(tool.id)
        if (!r.ok) {
          failed.add(tool.id)
          missing.push(r.message || t('No se pudo instalar {name}.', { name: tool.label }))
        }
      } catch (e) {
        failed.add(tool.id)
        missing.push(errorText(e))
      }
    }
    await detect()
    setInstalling(null)
    if (missing.length) setError(missing.join(' '))
  }

  async function finish(): Promise<void> {
    try {
      await api?.setupFinish()
    } finally {
      useCowork.getState().openSetup(false)
    }
  }

  const order = kywaiMode || firstKywai ? KYWAI_ORDER : ORDER
  // Los agentes de «Tus agentes» se conectan dentro de ese paso.
  const shown: Step = pos >= 0 && (step === 'install' || step === 'connect') ? 'more' : step
  const index = order.indexOf(shown)
  const inQueue = pos >= 0 && (step === 'install' || step === 'connect')
  const owned = new Set(agents.filter((x) => !x.isSubagent).map((x) => x.cli?.presetId ?? x.provider))
  const name = agent?.name ?? ''

  return toBody(
    <div className={s.backdrop} role="dialog" aria-modal="true" aria-labelledby="first-agent-title">
      <div className={s.dialog}>
        <div className={s.progress} aria-hidden="true">
          {order.map((st, i) => (
            <i key={st} className={cx(i <= index && s.on)} />
          ))}
        </div>
        <header className={s.head}>
          <p className={s.stepNo}>{t('Paso {n} de {total}', { n: index + 1, total: order.length })}</p>
          <button type="button" className={cx(u.iconBtn, s.close)} aria-label={t('Ahora no')} title={t('Ahora no')} onClick={() => setHidden(true)}>
            <X size={18} />
          </button>
        </header>

        <div className={s.body}>
          {step === 'welcome' && (
            <>
              <h2 id="first-agent-title" className={s.title}>{t('Te damos la bienvenida a kywai')}</h2>
              {kywaiMode ? (
                <div className={s.intro}>
                  <img className={s.heroImg} src={plushImage('kywai', 128)} alt="" width={64} height={64} />
                  <p className={s.lead}>{t('Tu primer agente ya está puesto: el Agente kywai. No necesitas claves ni suscripciones, solo enlazar tu cuenta kywai (es gratis). Cuando quieras, añades otros.')}</p>
                </div>
              ) : (
                <p className={s.lead}>{t('En unos minutos dejas listo tu primer agente. Te guiamos paso a paso: elegirlo, instalar lo que haga falta, conectarlo y probarlo.')}</p>
              )}
              <ol className={s.plan}>
                <li><Sparkles size={16} aria-hidden="true" /><span><strong>{t('Conecta tus agentes')}</strong>{t('El Agente kywai y, si quieres, todos los que ya usas, de una vez.')}</span></li>
              </ol>
              <label className={s.field}>
                <span>{t('Idioma')}</span>
                <select value={lang()} onChange={(e) => void chooseLang(e.target.value as Lang)}>
                  {LANGS.map((l) => (
                    <option key={l.id} value={l.id}>{l.name}</option>
                  ))}
                </select>
              </label>
              <p className={s.hint}>{t('Elegido según el idioma y la región de tu equipo. Puedes cambiarlo cuando quieras en ⚙ → Ajustes.')}</p>
              {kywaiMode && <p className={s.hint}>{t('Cuesta 1 crédito kywai cada {n} respuestas; tu cuenta trae créditos de regalo.', { n: kywai?.perCredit ?? 20 })}</p>}
              {kywaiMode && kywai?.available && !kywai.online && (
                <p className={s.hint}>{t('Ahora mismo está ocupado o descansando: puedes seguir y responderá en cuanto vuelva.')}</p>
              )}
            </>
          )}

          {step === 'choose' && (
            <>
              <h2 id="first-agent-title" className={s.title}>{t('¿Con qué agente empiezas?')}</h2>
              <p className={s.lead}>{t('Elige uno. Luego podrás añadir más a tu equipo.')}</p>
              <div className={s.choices} role="radiogroup" aria-label={t('Tu primer agente')}>
                {CHOICES.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    role="radio"
                    aria-checked={choice === c.id}
                    className={cx(s.choice, choice === c.id && s.picked)}
                    onClick={() => setChoice(c.id)}
                  >
                    <span className={s.radio} aria-hidden="true" />
                    <Face id={c.id} />
                    <span className={s.choiceText}>
                      <strong>
                        {c.id === 'hermes' ? c.title : (catalogEntry(c.id)?.name ?? c.title)}
                      </strong>
                      <span>{t(catalogEntry(c.id)?.summary ?? '')}</span>
                      <span className={s.how}>{t(c.how)}</span>
                    </span>
                  </button>
                ))}
              </div>
              <button type="button" className={cx(u.btn, u.btnGhost, s.more)} onClick={() => setCatalog(true)}>
                <LayoutGrid size={14} aria-hidden="true" />
                {t('Ver todos los agentes (Muse, agente local, Aider, Grok…)')}
              </button>
            </>
          )}

          {step === 'install' && agent && (
            <>
              {inQueue && <p className={s.stepNo}>{t('Agente {n} de {total}: {name}', { n: pos + 1, total: queue.length, name })}</p>}
              <h2 id="first-agent-title" className={s.title}>{t('Instalamos lo que falta')}</h2>
              <p className={s.lead}>{t('{name} necesita su programa en este equipo. kywai lo instala por ti, sin abrir la terminal.', { name })}</p>
              {!tools ? (
                <p className={s.hint}>
                  <LoaderCircle size={14} className={u.spin} aria-hidden="true" /> {t('Comprobando qué hay instalado…')}
                </p>
              ) : (
                <ul className={s.checks}>
                  {batch.map((tool) => (
                    <li key={tool.id} className={cx(tool.installed && s.done)}>
                      {tool.installed ? <CircleCheck size={18} aria-hidden="true" /> : installing === tool.id ? <LoaderCircle size={18} className={u.spin} aria-hidden="true" /> : <span className={s.pending} aria-hidden="true" />}
                      <span>
                        <strong>{tool.label}</strong>
                        <span className={s.hint}>
                          {tool.installed ? (tool.version ? t('Instalado ({version})', { version: tool.version }) : t('Instalado')) : installing === tool.id ? t('Instalando…') : tool.canInstall ? t('Falta instalarlo') : t('Descárgalo e instálalo, luego pulsa «Comprobar».')}
                        </span>
                      </span>
                      {!tool.installed && !tool.canInstall && (
                        <a className={cx(u.btn, u.btnSm)} href={tool.url} target="_blank" rel="noreferrer">
                          <ExternalLink size={13} aria-hidden="true" />
                          {t('Descargar')}
                        </a>
                      )}
                    </li>
                  ))}
                  {agent.provider === 'hermes' && (
                    <li>
                      <span className={s.pending} aria-hidden="true" />
                      <span>
                        <strong>OmniRoute</strong>
                        <span className={s.hint}>{t('Se instala y se enciende en el paso siguiente, con un clic.')}</span>
                      </span>
                    </li>
                  )}
                </ul>
              )}
              {tools && !allInstalled && (
                <div className={s.row}>
                  {needed.some((tool) => !tool.installed && tool.canInstall) && (
                    <button type="button" className={cx(u.btn, u.btnPrimary)} disabled={!!installing} onClick={() => void installAll()}>
                      {installing ? <LoaderCircle size={14} className={u.spin} aria-hidden="true" /> : <Download size={14} aria-hidden="true" />}
                      {installing ? t('Instalando…') : t('Instalar')}
                    </button>
                  )}
                  <button type="button" className={u.btn} disabled={!!installing} onClick={() => void detect()}>
                    <RefreshCw size={14} aria-hidden="true" />
                    {t('Comprobar')}
                  </button>
                </div>
              )}
              {tools && allInstalled && <p className={s.ok}>{t('Todo listo. Ahora lo conectamos.')}</p>}
            </>
          )}

          {step === 'connect' && agentId && (
            <>
              {inQueue && <p className={s.stepNo}>{t('Agente {n} de {total}: {name}', { n: pos + 1, total: queue.length, name })}</p>}
              <h2 id="first-agent-title" className={s.title}>{t('Conéctalo y pruébalo')}</h2>
              <p className={s.lead}>
                {agent?.provider === 'kywai'
                  ? t('Enlaza tu cuenta kywai (crearla es gratis): se abre una página, confirmas que el código coincide y listo. Se prueba solo.')
                  : agent?.provider === 'hermes'
                    ? t('Pulsa «Instalar y preparar OmniRoute», conecta en su panel un proveedor de modelos (los hay gratis) y prueba que Hermes responde.')
                    : t('Inicia sesión con tu cuenta (o pon una clave) y prueba que responde.')}
              </p>
              <ConfigureAgent agentId={agentId} firstRun onChecked={onChecked} onDone={afterConnect} />
              {answer !== null && <p className={s.ok}>{t('{name} ha respondido. Ya puedes seguir.', { name })}</p>}
            </>
          )}

          {step === 'more' && (
            <>
              <h2 id="first-agent-title" className={s.title}>{t('Conecta todos tus agentes')}</h2>
              <p className={s.lead}>{t('El Agente kywai ya está en tu equipo. Si usas otros (Claude, ChatGPT, Gemini…), márcalos y los conectamos todos ahora, uno tras otro.')}</p>
              <ul className={s.team}>
                {agents.filter((x) => !x.isSubagent && !x.specialty).map((x) => (
                  <li key={x.id}>
                    <Face id={x.cli?.presetId ?? (x.provider === 'kywai' ? 'kywai' : x.id)} size={28} />
                    <strong>{x.name}</strong>
                    <span className={s.connected}><Check size={13} aria-hidden="true" />{t('Conectado')}</span>
                  </li>
                ))}
              </ul>
              <div className={s.grid} role="group" aria-label={t('Agentes que también usas')}>
                {CHOICES.filter((c) => !owned.has(c.id)).map((c) => {
                  const on = picks.includes(c.id)
                  return (
                    <button key={c.id} type="button" role="checkbox" aria-checked={on} className={cx(s.choice, s.tile, on && s.picked)} onClick={() => setPicks(on ? picks.filter((p) => p !== c.id) : [...picks, c.id])}>
                      <span className={cx(s.box, on && s.boxOn)} aria-hidden="true">{on && <Check size={12} />}</span>
                      <Face id={c.id} size={30} />
                      <span className={s.choiceText}>
                        <strong>{c.id === 'hermes' ? c.title : (catalogEntry(c.id)?.name ?? c.title)}</strong>
                        <span className={s.how}>{t(c.how)}</span>
                      </span>
                    </button>
                  )
                })}
              </div>
              <button type="button" className={cx(u.btn, u.btnGhost, s.more)} onClick={() => setCatalog(true)}>
                <LayoutGrid size={14} aria-hidden="true" />
                {t('Ver todos los agentes (Muse, agente local, Aider, Grok…)')}
              </button>
            </>
          )}

          {step === 'done' && (
            <div className={s.finale}>
              <CircleCheck size={44} className={s.bigOk} aria-hidden="true" />
              <h2 id="first-agent-title" className={s.title}>{t('{name} ya está en tu equipo', { name })}</h2>
              {answer ? <blockquote className={s.quote}>«{answer}»</blockquote> : null}
              <p className={s.lead}>{t('Ahora te enseño lo esencial de kywai en un minuto. Cuando quieras, añade más agentes desde ⚙ → Configurar agentes.')}</p>
            </div>
          )}

          {error && <p className={s.error} role="alert">{error}</p>}
        </div>

        <footer className={s.foot}>
          {step === 'welcome' ? (
            <span className={s.row}>
              <button type="button" className={cx(u.btn, u.btnGhost)} onClick={() => setHidden(true)}>{t('Ahora no')}</button>
              {kywaiMode && (
                <button type="button" className={cx(u.btn, u.btnGhost)} onClick={() => { setOwn(true); setStep('choose') }}>{t('Prefiero empezar con otro agente')}</button>
              )}
            </span>
          ) : inQueue ? (
            <button type="button" className={cx(u.btn, u.btnGhost)} onClick={afterConnect}>{t('Saltar este agente')}</button>
          ) : step === 'more' ? (
            <button type="button" className={cx(u.btn, u.btnGhost)} disabled={busy} onClick={() => setStep('done')}>{t('Seguir sin más agentes')}</button>
          ) : step === 'choose' ? (
            <button type="button" className={cx(u.btn, u.btnGhost)} onClick={() => setStep('welcome')}>
              <ArrowLeft size={14} aria-hidden="true" />
              {t('Atrás')}
            </button>
          ) : (
            <span />
          )}
          {step === 'welcome' && (
            <button type="button" className={cx(u.btn, u.btnPrimary)} disabled={!kywaiLoaded || busy} onClick={() => (kywaiMode ? void startKywai() : setStep('choose'))}>
              {busy ? <LoaderCircle size={14} className={u.spin} aria-hidden="true" /> : null}
              {t('Empezar')}
              <ArrowRight size={14} aria-hidden="true" />
            </button>
          )}
          {step === 'choose' && (
            <button type="button" className={cx(u.btn, u.btnPrimary)} disabled={!choice || busy} onClick={() => void addChosen()}>
              {busy ? <LoaderCircle size={14} className={u.spin} aria-hidden="true" /> : null}
              {t('Siguiente')}
              <ArrowRight size={14} aria-hidden="true" />
            </button>
          )}
          {step === 'more' && (
            <button type="button" className={cx(u.btn, u.btnPrimary)} disabled={busy} onClick={() => void connectMore()}>
              {busy ? <LoaderCircle size={14} className={u.spin} aria-hidden="true" /> : null}
              {picks.length + extra.length ? t('Conectar {n} agentes', { n: picks.length + extra.length }) : t('Siguiente')}
              <ArrowRight size={14} aria-hidden="true" />
            </button>
          )}
          {step === 'install' && (
            <button type="button" className={cx(u.btn, u.btnPrimary)} disabled={!allInstalled} onClick={() => setStep('connect')}>
              {t('Siguiente')}
              <ArrowRight size={14} aria-hidden="true" />
            </button>
          )}
          {step === 'connect' && (
            <button type="button" className={cx(u.btn, u.btnPrimary)} disabled={answer === null} title={answer === null ? t('Primero pruébalo: tiene que responder.') : undefined} onClick={afterConnect}>
              {t('Siguiente')}
              <ArrowRight size={14} aria-hidden="true" />
            </button>
          )}
          {step === 'done' && (
            <button type="button" className={cx(u.btn, u.btnPrimary)} onClick={() => void finish()}>
              {t('Ir a kywai')}
              <ArrowRight size={14} aria-hidden="true" />
            </button>
          )}
        </footer>
      </div>

      {catalog && (
        <AddAgent
          existing={agents}
          onClose={() => setCatalog(false)}
          onAdded={(id) => {
            setCatalog(false)
            // En «Tus agentes», el del catálogo se suma a los que se conectan uno tras otro.
            if (step === 'more') {
              setExtra((x) => [...x, id])
              return
            }
            setAgentId(id)
            setChoice(null)
            setAnswer(null)
            setStep('install')
          }}
        />
      )}
    </div>
  )
}
