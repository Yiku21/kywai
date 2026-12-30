// «Configura tu agente»: lo que sale en la ventana «Añadir un agente» justo después de pulsar «Añadir». Se conecta
// (con la cuenta propia, con una clave o sin nada), se elige su modelo y se prueba con un mensaje de verdad, todo en
// la misma ventana: sin ir a Mi cuenta ni al asistente. En kywai cloud lo hace el espacio (cloudAgent*); en la app
// del equipo servidor, sus instaladores y su ventana de inicio de sesión; desde otro dispositivo de una self host,
// las claves y las sesiones se quedan en el servidor y aquí solo se prueba.
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { CircleCheck, CircleX, Copy, ExternalLink, KeyRound, LoaderCircle, LogIn, Network, Play, Search, Sparkles, Trash2, UserRound } from 'lucide-react'
import type { AgentCheckResult, AgentConfig, CloudAgentJob, KywaiAgentInfo, KywaiIaInfo, KywaiIaNivel, CloudAgentLogin, CloudAgentSetup, EndpointModels, HermesEndpointKind, HermesEndpointResult, ModelOption, OmniRoutePrepared, OmniRouteState, SetupAuth, SetupTool, SetupToolId } from '@shared/types'
import { agentWays } from '@shared/agentWays'
import { deviceKey } from '@shared/agentKeys'
import { ENDPOINT_PRESETS, endpointAgent, normalizeEndpoint, pickEndpointModel, type EndpointPreset } from '@shared/agentEndpoint'
import { installOrder } from '@shared/setupTool'
import { isLocalEngine } from '@shared/localEngines'
import type { KywaiAppsStatus } from '@shared/kywaiApps'
import { LocalEngineChooser } from '../quota/LocalEnginePicker'
import { api, clientBridge, enEsteEquipo } from '@/lib/api'
import { modelText, saveAgentModel } from '@/lib/agentModel'
import { agentLogo } from '@/lib/agentLogo'
import { RobotAvatar } from '@/lib/RobotAvatar'
import { applyConfig, useCowork } from '@/store/cowork'
import { cx, errorText } from '../common/util'
import u from '../common/ui.module.css'
import s from './ConfigureAgent.module.css'
import { lang, t } from '@/lib/i18n'
import { DiagSteps } from '../common/DiagSteps'
import { appsProblem } from '../settings/ConnectorsTab'
import { IconSwap } from '../common/IconSwap'

type Way = 'account' | 'key' | 'none' | 'endpoint'
/** cloud: espacio de kywai cloud · here: la app del equipo servidor · remote: otro dispositivo de una self host. */
type Where = 'cloud' | 'here' | 'remote'

const POLL_MS = 2500
const GEMINI_KEY_URL = 'https://aistudio.google.com/apikey'
const OPENROUTER_KEY_URL = 'https://openrouter.ai/keys'
const OMNIROUTE_REPO = 'https://github.com/diegosouzapw/OmniRoute'
const OMNIROUTE_LOCAL = 'http://127.0.0.1:20128/v1'
/** Mi cuenta: conectar tu Claude o tu ChatGPT al OmniRoute del espacio. */
const SPACE_OMNIROUTE_LOGIN = (provider: 'claude' | 'codex'): string => `https://cuenta.kywai.app/cuenta/agentes/omniroute-${provider}/cuenta?origen=configuracion`
/** El panel entero del OmniRoute de tu espacio, en el navegador (Mi cuenta da el pase). */
const SPACE_OMNIROUTE_PANEL = 'https://cuenta.kywai.app/cuenta/omniroute/panel'
/** Claude Code y Codex también aceptan una clave de API en la app (se cobra por uso, aparte de la suscripción). */
const BUILTIN_KEY: Record<string, { label: string; url: string }> = {
  claude: { label: 'la clave de API de Anthropic', url: 'https://console.anthropic.com/settings/keys' },
  codex: { label: 'la clave de API de OpenAI', url: 'https://platform.openai.com/api-keys' }
}

/** Qué clave acepta en la app: la de su ficha, la de la tabla común con la nube o la de Claude/Codex. */
function serverKeyInfo(a: AgentConfig, preset: string): { label: string; url: string } | null {
  if (a.cli?.apiKey && !a.cli.endpoint) return a.cli.apiKey
  if (a.cli) return deviceKey(preset) ?? null
  return !a.accountId ? (BUILTIN_KEY[a.provider] ?? null) : null
}

/** El id de catálogo del agente (sus formas de conectarse). */
function presetOf(a: AgentConfig): string {
  return a.cli?.presetId ?? (a.provider === 'cli' ? a.id : a.provider)
}

/** Dónde inicia sesión en la app del servidor (igual que el asistente). */
function loginTool(a: AgentConfig): SetupToolId | null {
  if (a.provider === 'cli') return `cli:${a.id}`
  if (a.accountId && (a.provider === 'claude' || a.provider === 'codex' || a.provider === 'gemini')) return `account:${a.id}`
  if (a.provider === 'claude' || a.provider === 'codex' || a.provider === 'gemini' || a.provider === 'hermes' || a.provider === 'muse') return a.provider
  return null
}

/** Lo que hay que contar de un fallo al conectar en la nube. */
function jobError(job: CloudAgentJob): string {
  if (job.reason === 'install') return t('No se pudo instalar su programa. Espera un momento y vuelve a intentarlo.')
  if (job.reason === 'key') return t('Esa clave no parece correcta. Cópiala entera y pégala de nuevo.')
  if (job.reason === 'rejected') return t('Tu proveedor no acepta esa clave (no es válida, caducó o la borraste). Crea otra y pégala de nuevo.')
  if (job.reason === 'quota') return t('La clave entra, pero no tiene saldo o su nivel gratuito no incluye estos modelos. Revisa el límite de tu clave en la web de tu proveedor.')
  if (job.reason === 'model') return t('La clave entra, pero ninguno de sus modelos respondió. Elige otro modelo abajo y vuelve a probar.')
  if (job.reason === 'busy') return t('La clave entra, pero tu proveedor está saturado ahora mismo. Vuelve a probar en unos minutos o elige otro modelo abajo.')
  if (job.reason === 'network') return t('Tu espacio no llega a tu proveedor ahora mismo. Vuelve a probar en unos minutos.')
  return t('No respondió con esa clave. Revisa la clave y el saldo de tu proveedor.')
}

function loginError(login: CloudAgentLogin): string {
  if (login.status === 'expired') return t('El inicio de sesión caducó. Vuelve a empezarlo.')
  if (login.status === 'cancelled') return t('Inicio de sesión cancelado.')
  if (login.reason === 'busy') return t('Otro agente está iniciando sesión ahora. Termina ese primero.')
  if (login.reason === 'install') return t('No se pudo instalar su programa. Espera un momento y vuelve a intentarlo.')
  if (login.reason === 'code' && login.pasteUrl) return t('No aceptó esa dirección. Vuelve a empezar y pega la dirección entera de la página que no carga.')
  if (login.reason === 'code') return t('No aceptó ese código. Cópialo entero desde la web y vuelve a intentarlo.')
  if (login.reason === 'quota') return t('Entraste, pero tu cuenta no tiene saldo o cupo para usar el modelo. Recarga créditos en su web o conéctalo con una clave de tu proveedor.')
  if (login.reason === 'auth') return t('Entraste, pero tu cuenta no le dejó un modelo listo para usar fuera de su web. Conéctalo con una clave de tu proveedor.')
  if (login.reason === 'test') return t('Entraste, pero no respondió a la prueba. Revisa que tu plan lo incluya.')
  return t('No se pudo iniciar sesión. Vuelve a intentarlo en un momento.')
}

export function ConfigureAgent({
  agentId,
  onDone,
  existing = false,
  firstRun = false,
  onChecked
}: {
  agentId: string
  onDone: () => void
  existing?: boolean
  /** Dentro de «Tu primer agente»: el pie no dice «Más tarde». */
  firstRun?: boolean
  /** Cada prueba terminada (el asistente de la primera vez pasa a «Listo» cuando responde). */
  onChecked?: (result: AgentCheckResult) => void
}) {
  const agent = useCowork((st) => st.config.agents.find((a) => a.id === agentId))
  // Si el agente no llega a la app (se perdió el aviso del servidor), se pide la configuración otra vez.
  useEffect(() => {
    if (agent || !api) return
    const id = setInterval(() => {
      void api?.getConfig().then(applyConfig).catch(() => undefined)
    }, 3000)
    return () => clearInterval(id)
  }, [agent])
  const [where, setWhere] = useState<Where | null>(enEsteEquipo ? 'here' : null)
  const [cloud, setCloud] = useState<CloudAgentSetup | null>(null)
  const [way, setWay] = useState<Way | null>(null)
  const [check, setCheck] = useState<AgentCheckResult | 'running' | null>(null)

  // En el navegador o un cliente: kywai cloud si el espacio sabe configurar agentes; si no, una self host.
  useEffect(() => {
    if (enEsteEquipo || !api?.cloudAgentSetup) return
    let alive = true
    api.cloudAgentSetup(agentId).then(
      (info) => {
        if (!alive) return
        setCloud(info)
        setWhere('cloud')
      },
      () => alive && setWhere('remote')
    )
    return () => {
      alive = false
    }
  }, [agentId])

  const preset = agent ? presetOf(agent) : ''
  const ways = agentWays(preset)
  const tool = agent ? loginTool(agent) : null
  const geminiLike = agent?.provider === 'gemini'
  // Hermes: su clave puede ser de OpenRouter, de OmniRoute o de otra dirección compatible con OpenAI (HermesConnect).
  const hermes = agent?.provider === 'hermes'
  // Qué formas hay aquí: en la nube, las que sabe el espacio; en el servidor, su inicio de sesión y su clave.
  const can: Record<Way, boolean> =
    where === 'cloud'
      ? { account: !!cloud?.account, key: !!cloud?.key, none: !!cloud?.none, endpoint: !!agent?.cli && endpointAgent(preset) && !agent.accountId }
      : where === 'here' && agent
        ? { account: !!tool && (agent.provider !== 'cli' || !!agent.cli?.login), key: geminiLike || hermes || !!serverKeyInfo(agent, preset), none: !!ways.none, endpoint: !!agent.cli && endpointAgent(preset) && !agent.accountId }
        : { account: false, key: false, none: false, endpoint: false }
  const order: Way[] = (where === 'cloud' ? cloud?.keyFirst : ways.keyFree || !ways.account) ? ['none', 'key', 'account', 'endpoint'] : ['none', 'account', 'key', 'endpoint']
  const available = order.filter((w) => can[w])

  useEffect(() => {
    // Si ya va por «Otra dirección», se abre en esa pestaña.
    if (!way && available.length) {
      // Hermes abre como los demás (25 nov 2026: OmniRoute ya no es lo recomendado; sigue en «Clave de API»).
      setWay(agent?.cli?.endpoint && available.includes('endpoint') ? 'endpoint' : available[0])
    }
  }, [way, available.join()]) // eslint-disable-line react-hooks/exhaustive-deps

  const runCheck = useCallback(async () => {
    const a = api
    if (!a) return
    setCheck('running')
    let result: AgentCheckResult
    try {
      result = await a.checkAgent(agentId, lang())
    } catch (e) {
      result = { ok: false, error: errorText(e) }
    }
    setCheck(result)
    onChecked?.(result)
  }, [agentId, onChecked])

  if (!agent) {
    return (
      <div className={s.pane}>
        <p className={s.muted}>
          <LoaderCircle size={14} className={u.spin} aria-hidden="true" /> {t('Preparando el agente…')}
        </p>
      </div>
    )
  }

  const logo = agentLogo(preset)
  const provider = where === 'cloud' && cloud?.account ? t(cloud.account.provider) : ways.account ? t(ways.account) : agent.name
  const label = (w: Way): string => (w === 'none' ? t('Sin cuenta') : w === 'account' ? t('Tu cuenta de {provider}', { provider }) : w === 'endpoint' ? t('Otra dirección') : t('Clave de API'))

  return (
    <div className={s.pane} style={{ ['--agent' as string]: agent.color }}>
      <header className={s.who}>
        {logo ? (
          <span className={s.logo} aria-hidden="true">
            <img src={logo} alt="" width={30} height={30} />
          </span>
        ) : (
          <RobotAvatar agent={agent} size={44} />
        )}
        <div className={s.whoText}>
          <h3 className={s.whoName}>{t('Configura {name}', { name: agent.name })}</h3>
          <p className={s.muted}>{existing ? t('Cambia su cuenta o su clave, quítalas, elige su modelo o pruébalo.') : t('Ya está en tu equipo. Conéctalo, elige su modelo y pruébalo aquí mismo.')}</p>
        </div>
      </header>

      <Section n={1} title={t('Conéctalo')}>
        {where === null ? (
          <p className={s.muted}>
            <LoaderCircle size={13} className={u.spin} aria-hidden="true" /> {t('Comprobando…')}
          </p>
        ) : agent.provider === 'kywai' ? (
          // El modelo propio de kywai: viene con el espacio o usa la cuenta kywai enlazada; no hay clave que conectar.
          // En «Tu primer agente» se prueba solo en cuanto la cuenta está enlazada: sin pulsar nada más.
          <KywaiIncluded onReady={firstRun ? () => void runCheck() : undefined} />
        ) : ways.onDevice || isLocalEngine(agent.provider) ? (
          // «Modelo local»: se elige el programa (Ollama, LM Studio, Colibri o AirLLM) y kywai lo deja listo.
          <LocalEngineChooser agentId={agentId} />
        ) : where === 'remote' ? (
          <p className={s.note}>{t('Las sesiones y las claves se guardan en el equipo servidor: conéctalo desde la app de kywai de ese equipo. Desde aquí puedes elegir su modelo y probarlo.')}</p>
        ) : available.length === 0 ? (
          // En kywai Cloud, otra cuenta de Codex o de Gemini aún no puede iniciar sesión (la de Claude sí): se dice claro.
          <p className={s.muted}>{where === 'cloud' && agent.accountId ? t('En kywai Cloud, de momento solo se puede añadir otra cuenta de Claude. Esta cuenta de {provider} se puede probar, pero no iniciar sesión desde aquí.', { provider: agent.name }) : t('Usa la sesión que ya tengas iniciada en su programa. Pruébalo abajo para comprobarlo.')}</p>
        ) : (
          <>
            {available.length > 1 && (
              <div className={s.tabs} role="tablist" aria-label={t('Formas de conectarlo')}>
                {available.map((w, i) => (
                  <button key={w} type="button" role="tab" aria-selected={way === w} className={cx(s.tab, way === w && s.tabOn)} onClick={() => setWay(w)}>
                    {w === 'none' ? <Sparkles size={13} aria-hidden="true" /> : w === 'account' ? <UserRound size={13} aria-hidden="true" /> : w === 'endpoint' ? <Network size={13} aria-hidden="true" /> : <KeyRound size={13} aria-hidden="true" />}
                    {label(w)}
                    {i === 0 && <span className={s.badge}>{t('Recomendado')}</span>}
                  </button>
                ))}
              </div>
            )}
            {geminiLike && (
              // 25 nov 2026: con Google AI Pro, «Iniciar sesión» decía que la cuenta no es de pago. Google ya no deja usar
              // Gemini CLI con cuentas personales (ni Pro ni Ultra): esas suscripciones van con Antigravity CLI.
              <p className={s.note}>{t('¿Tienes Google AI Pro o Ultra? Google ya no deja usarlo con Gemini CLI: úsalo con el agente Antigravity CLI (Añadir agente). Para Gemini, pon una clave gratis de Google AI Studio.')}</p>
            )}
            {way === 'none' && <p className={s.muted}>{t('Funciona con sus modelos gratuitos, sin registrarte. Pruébalo abajo.')}</p>}
            {way === 'account' && where === 'cloud' && <CloudAccount agentId={agentId} provider={provider} another={!!agent.accountId} onConnected={runCheck} />}
            {way === 'account' && where === 'here' && tool && <ServerAccount agent={agent} tool={tool} onConnected={runCheck} />}
            {way === 'key' && hermes && (where === 'here' || cloud?.key) && <HermesConnect agent={agent} cloud={where === 'cloud' ? cloud : null} onConnected={runCheck} />}
            {way === 'key' && !hermes && where === 'cloud' && cloud?.key && <CloudKey agentId={agentId} info={cloud.key} saved={cloud.keySaved} onConnected={runCheck} />}
            {way === 'key' && !hermes && where === 'here' && <ServerKey agent={agent} gemini={geminiLike} info={serverKeyInfo(agent, preset)} onConnected={runCheck} />}
            {way === 'endpoint' && <EndpointConnect agent={agent} cloud={where === 'cloud'} onConnected={runCheck} />}
            {(where === 'cloud' ? !!(cloud?.account || cloud?.key || agent.cli?.endpoint) : !!agent.cli?.apiKey || hermes || !!agent.cli?.endpoint || (!agent.cli && !!serverKeyInfo(agent, preset))) && (
              <Forget agent={agent} cloud={where === 'cloud'} onForgot={() => setCheck(null)} />
            )}
          </>
        )}
      </Section>

      <Section n={2} title={t('Modelo')}>
        <ModelPicker agent={agent} />
      </Section>

      <Section n={3} title={t('Pruébalo')}>
        <div className={s.testRow}>
          <button type="button" className={cx(u.btn, u.btnSm, u.btnPrimary)} disabled={check === 'running'} onClick={() => void runCheck()}>
            {check === 'running' ? <LoaderCircle size={13} className={u.spin} aria-hidden="true" /> : <Play size={13} aria-hidden="true" />}
            {check === 'running' ? t('Probando…') : t('Probar')}
          </button>
          <span className={s.muted}>{t('Le manda un mensaje corto y te enseña lo que contesta.')}</span>
        </div>
        {check && check !== 'running' && (
          <div className={cx(s.result, check.ok ? s.resultOk : s.resultBad)} role="status">
            {check.ok ? <CircleCheck size={16} aria-hidden="true" /> : <CircleX size={16} aria-hidden="true" />}
            <div>
              <strong>
                {check.ok
                  ? t('{name} responde', { name: agent.name })
                  : check.stuckAt
                    ? t('{name} se atasca en: {step}', { name: agent.name, step: check.steps?.find((x) => x.id === check.stuckAt)?.label ?? '' })
                    : t('{name} no responde', { name: agent.name })}
              </strong>
              {check.steps?.length ? <DiagSteps steps={check.steps} /> : <p>{check.ok ? `«${check.reply ?? ''}»` : check.error}</p>}
            </div>
          </div>
        )}
      </Section>

      {!firstRun && <footer className={s.foot}>
        <p className={s.muted}>{t('El agente ya está en tu equipo aunque cierres esta ventana.')}</p>
        <button type="button" className={cx(u.btn, check && check !== 'running' && check.ok ? u.btnPrimary : undefined)} onClick={onDone}>
          {check && check !== 'running' && check.ok ? t('Hecho') : existing ? t('Cerrar') : t('Más tarde')}
        </button>
      </footer>}
    </div>
  )
}

/**
 * «Agente kywai»: en kywai Cloud ya viene con el espacio; en la app del equipo usa la cuenta kywai enlazada, y si
 * falta se enlaza aquí mismo (el mismo enlace de Ajustes → Conectores). Dice cuánto cuesta, los créditos que quedan
 * y si responde ahora.
 */
export function KywaiIncluded({ onReady }: { onReady?: () => void } = {}) {
  const [info, setInfo] = useState<KywaiAgentInfo | null>(null)
  // `onReady`: se llama una sola vez, cuando el agente ya se puede usar (cuenta enlazada y modelo encendido).
  const readyOnce = useRef(false)
  const ready = info?.available === true && !info.needsLink
  useEffect(() => {
    if (!ready || readyOnce.current) return
    readyOnce.current = true
    onReady?.()
  }, [ready, onReady])
  const [link, setLink] = useState<KywaiAppsStatus | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const alive = useRef(true)
  const load = useCallback(async (fresh = false): Promise<void> => {
    const i = await api?.getKywaiAgent?.(fresh).catch(() => null)
    if (alive.current && i) setInfo(i)
  }, [])
  useEffect(() => {
    alive.current = true
    void load()
    return () => {
      alive.current = false
    }
  }, [load])
  // Esperando la confirmación en el navegador: se mira cada pocos segundos y, ya enlazada, se pregunta al portal.
  useEffect(() => {
    if (!link?.waiting) return
    const id = setInterval(() => {
      void api?.kywaiAppsStatus?.().then(
        (st) => {
          if (!alive.current) return
          setLink(st)
          if (st.linked) void load(true)
        },
        () => undefined
      )
    }, 2500)
    return () => clearInterval(id)
  }, [link?.waiting, load])
  const run = async (fn: () => Promise<KywaiAppsStatus>): Promise<void> => {
    setBusy(true)
    setError(null)
    try {
      const r = await fn()
      if (!alive.current) return
      setLink(r)
      if (r.linkUrl && r.waiting) void api?.openExternal(r.linkUrl)
      if (r.linked) await load(true)
    } catch (e) {
      if (alive.current) setError(errorText(e))
    } finally {
      if (alive.current) setBusy(false)
    }
  }
  const n = info?.perCredit ?? 20
  const price = t('Cuesta 1 crédito kywai cada {n} respuestas (cada paso de una tarea cuenta como una respuesta).', { n })
  if (info?.needsLink) {
    return (
      <>
        <p className={s.muted}>{t('Funciona con tu cuenta kywai: enlázala con este equipo y listo, sin ninguna clave. Crear la cuenta es gratis.')}</p>
        <p className={s.note}>{price}</p>
        {link?.waiting ? (
          <>
            <p className={s.muted}>{t('Confirma el enlace en la página de Mi cuenta que se ha abierto. Comprueba que muestra este código:')}</p>
            <p>
              <span className={s.code}>{link.code}</span>
            </p>
            <div className={s.inline}>
              {link.linkUrl && (
                <button type="button" className={cx(u.btn, u.btnSm)} onClick={() => void api?.openExternal(link.linkUrl!)}>
                  {t('Abrir otra vez')}
                </button>
              )}
              <button type="button" className={cx(u.btn, u.btnSm)} disabled={busy} onClick={() => void run(() => api!.kywaiAppsCancel())}>
                {t('Cancelar')}
              </button>
            </div>
          </>
        ) : link?.linked ? (
          // Enlazada, pero el portal no la acepta para el agente: el enlace ya no vale.
          <p className={s.bad}>{t('Tu cuenta kywai no aceptó la conexión de este equipo. Vuelve a enlazarla en Ajustes → Conectores.')}</p>
        ) : (
          <div className={s.inline}>
            <button type="button" className={cx(u.btn, u.btnSm, u.btnPrimary)} disabled={busy || !api?.kywaiAppsLink} onClick={() => void run(() => api!.kywaiAppsLink())}>
              <LogIn size={14} aria-hidden="true" /> {t('Enlazar con mi cuenta kywai')}
            </button>
          </div>
        )}
        {link?.problem && (
          <p className={s.bad} role="alert">
            {appsProblem(link.problem)}
          </p>
        )}
        {error && (
          <p className={s.bad} role="alert">
            {error}
          </p>
        )}
      </>
    )
  }
  return (
    <>
      <p className={s.muted}>
        {info && !info.cloud
          ? t('Usa tu cuenta kywai, ya enlazada con este equipo: no hay que conectar ninguna clave.')
          : t('Ya viene incluido en tu espacio de kywai Cloud: no hay que conectar ninguna cuenta ni clave.')}
      </p>
      <p className={s.note}>
        {price}
        {info?.available ? ` ${t('Te quedan {credits} créditos.', { credits: info.credits.toLocaleString() })}` : ''}
      </p>
      {info && (!info.available || !info.online) && <p className={s.note}>{t('Ahora mismo no está disponible: prueba en unos minutos.')}</p>}
    </>
  )
}

function Section({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section className={s.section}>
      <h4 className={s.sectionTitle}>
        <span className={s.num}>{n}</span>
        {title}
      </h4>
      <div className={s.sectionBody}>{children}</div>
    </section>
  )
}

/** kywai cloud: entrar con la cuenta. El espacio lanza el inicio de sesión oficial y aquí sale su enlace y su código. */
/** `another`: es una «otra cuenta» (otro Claude con su propia sesión), no la de siempre. */
function CloudAccount({ agentId, provider, another = false, onConnected }: { agentId: string; provider: string; another?: boolean; onConnected: () => void }) {
  const [login, setLogin] = useState<CloudAgentLogin>({ status: 'idle' })
  const [code, setCode] = useState('')
  const [copied, setCopied] = useState(false)
  const announced = useRef(false)
  const active = login.status === 'starting' || login.status === 'pending' || login.status === 'checking'

  useEffect(() => {
    let alive = true
    api?.cloudAgentState?.(agentId).then((st) => alive && setLogin(st.login), () => undefined)
    return () => {
      alive = false
    }
  }, [agentId])

  useEffect(() => {
    if (!active) return
    const id = window.setInterval(() => {
      api?.cloudAgentState?.(agentId).then((st) => setLogin(st.login), () => undefined)
    }, POLL_MS)
    return () => window.clearInterval(id)
  }, [active, agentId])

  useEffect(() => {
    if (login.status === 'connected' && !announced.current) {
      announced.current = true
      onConnected()
    }
  }, [login.status, onConnected])

  async function act(action: 'start' | 'code' | 'cancel', value?: string): Promise<void> {
    try {
      const next = await api!.cloudAgentLogin!(agentId, action, value)
      if (action === 'start') announced.current = false
      setLogin(next)
      if (action === 'code') setCode('')
    } catch (e) {
      setLogin({ status: 'failed', reason: errorText(e) })
    }
  }

  if (login.status === 'connected') return <p className={s.ok}><CircleCheck size={14} aria-hidden="true" /> {t('Conectado con tu cuenta.')}</p>
  if (login.status === 'starting' || login.status === 'checking') {
    return (
      <p className={s.muted}>
        <LoaderCircle size={13} className={u.spin} aria-hidden="true" /> {login.status === 'starting' ? t('Preparando el inicio de sesión (si falta, se instala su programa)…') : t('Comprobando que funciona…')}
      </p>
    )
  }
  if (login.status === 'pending' && login.url) {
    return (
      <ol className={s.steps}>
        <li>
          {t('Abre la web de {provider} e inicia sesión.', { provider })}{' '}
          <button type="button" className={cx(u.btn, u.btnSm)} onClick={() => void api?.openExternal(login.url!)}>
            <ExternalLink size={13} aria-hidden="true" /> {t('Abrir la web')}
          </button>
        </li>
        {login.code && (
          <li>
            {t('Escribe allí este código:')}{' '}
            <code className={s.code}>{login.code}</code>
            <button
              type="button"
              className={cx(u.iconBtn, s.copy)}
              title={t('Copiar')}
              aria-label={t('Copiar')}
              onClick={() => void navigator.clipboard?.writeText(login.code!).then(() => setCopied(true), () => undefined)}
            >
              <IconSwap k={copied ? 'ok' : 'copy'} pulse={copied}>{copied ? <CircleCheck size={13} /> : <Copy size={13} />}</IconSwap>
            </button>
          </li>
        )}
        {login.paste ? (
          <li>
            {login.pasteUrl ? t('Al terminar, tu navegador abre una página que no carga (empieza por http://localhost). Es normal: copia su dirección entera y pégala aquí:') : t('Copia el código que te da la web y pégalo aquí:')}
            <form
              className={s.inline}
              onSubmit={(e) => {
                e.preventDefault()
                if (code.trim()) void act('code', code.trim())
              }}
            >
              <input className={s.input} value={code} onChange={(e) => setCode(e.target.value)} placeholder={login.pasteUrl ? 'http://localhost:…' : t('Código')} aria-label={login.pasteUrl ? t('Dirección de la página') : t('Código')} autoComplete="off" spellCheck={false} />
              <button type="submit" className={cx(u.btn, u.btnSm, u.btnPrimary)} disabled={!code.trim() || login.sent}>
                {login.sent ? (login.pasteUrl ? t('Dirección enviada') : t('Código enviado')) : login.pasteUrl ? t('Enviar la dirección') : t('Enviar código')}
              </button>
            </form>
          </li>
        ) : (
          <li className={s.muted}>
            <LoaderCircle size={12} className={u.spin} aria-hidden="true" /> {t('Esperando a que termines en la web…')}
          </li>
        )}
        <li className={s.stepPlain}>
          <button type="button" className={cx(u.btn, u.btnSm, u.btnGhost)} onClick={() => void act('cancel')}>
            {t('Cancelar')}
          </button>
        </li>
      </ol>
    )
  }
  return (
    <div className={s.stack}>
      {(login.status === 'failed' || login.status === 'expired' || login.status === 'cancelled') && <p className={s.bad}>{loginError(login)}</p>}
      <p className={s.muted}>{another ? t('Es otra cuenta, aparte de la de tu {provider} de siempre: entra con la suscripción que quieras usar en este agente. La de siempre no se toca.', { provider }) : t('Usa la suscripción que ya pagas, como en tu terminal: sin claves ni gastos extra.')}</p>
      <div>
        <button type="button" className={cx(u.btn, u.btnSm, u.btnPrimary)} onClick={() => void act('start')}>
          <LogIn size={13} aria-hidden="true" /> {another ? t('Iniciar sesión con otra cuenta de {provider}', { provider }) : t('Iniciar sesión')}
        </button>
      </div>
    </div>
  )
}

/** kywai cloud: pegar una clave. El espacio instala lo que falte, guarda la clave y la prueba de fondo. */
function CloudKey({ agentId, info, saved, onConnected }: { agentId: string; info: NonNullable<CloudAgentSetup['key']>; saved: boolean; onConnected: () => void }) {
  const [key, setKey] = useState('')
  const [user, setUser] = useState('')
  const [job, setJob] = useState<CloudAgentJob | null>(null)
  const running = job?.status === 'installing' || job?.status === 'testing'

  useEffect(() => {
    if (!running) return
    const id = window.setInterval(() => {
      api?.cloudAgentState?.(agentId).then((st) => {
        if (!st.key) return
        setJob(st.key)
        if (st.key.status === 'connected') onConnected()
      }, () => undefined)
    }, POLL_MS)
    return () => window.clearInterval(id)
  }, [running, agentId, onConnected])

  async function save(e: FormEvent): Promise<void> {
    e.preventDefault()
    if (!key.trim() || running) return
    try {
      const next = await api!.cloudAgentKey!(agentId, key.trim(), info.user ? user.trim() : undefined)
      setJob(next)
      if (next.status === 'connected') onConnected()
      if (next.status !== 'failed') setKey('')
    } catch (err) {
      setJob({ status: 'failed', reason: 'test' })
      console.error(errorText(err))
    }
  }

  return (
    <form className={s.stack} onSubmit={(e) => void save(e)}>
      {job?.status === 'connected' ? (
        <p className={s.ok}>
          <CircleCheck size={14} aria-hidden="true" /> {t('Clave guardada: respondió a la prueba.')}
          {job.model && <> {t('Tu clave no incluye el modelo elegido: se queda con {model}.', { model: job.model })}</>}
        </p>
      ) : saved && !job ? (
        <p className={s.muted}>{t('Ya tiene una clave guardada. Pega otra solo si quieres cambiarla.')}</p>
      ) : null}
      {job?.status === 'failed' && (
        <p className={s.bad}>
          {jobError(job)}
          {job.detail && <span className={s.detail}>{t(job.detail)}</span>}
        </p>
      )}
      {info.user && (
        <input className={s.input} type="email" value={user} onChange={(e) => setUser(e.target.value)} placeholder={info.user} aria-label={info.user} autoComplete="off" />
      )}
      <div className={s.inline}>
        <input
          className={s.input}
          type="password"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          placeholder={t('Pega aquí {label}', { label: info.label })}
          aria-label={info.label}
          autoComplete="off"
          disabled={running}
        />
        <button type="submit" className={cx(u.btn, u.btnSm, u.btnPrimary)} disabled={!key.trim() || running || (!!info.user && !user.trim())}>
          {running && <LoaderCircle size={13} className={u.spin} aria-hidden="true" />}
          {job?.status === 'installing' ? t('Instalando…') : job?.status === 'testing' ? t('Probando…') : t('Guardar y probar')}
        </button>
      </div>
      {info.url && (
        <button type="button" className={s.linkBtn} onClick={() => void api?.openExternal(info.url)}>
          <ExternalLink size={12} aria-hidden="true" /> {t('¿No tienes una? Consíguela aquí')}
        </button>
      )}
    </form>
  )
}

/** App del equipo servidor: instala su programa si falta y abre su ventana guiada de inicio de sesión. */
function ServerAccount({ agent, tool, onConnected }: { agent: AgentConfig; tool: SetupToolId; onConnected: () => void }) {
  const [auth, setAuth] = useState<SetupAuth | null>(null)
  const [phase, setPhase] = useState<'idle' | 'installing' | 'waiting'>('idle')
  const [error, setError] = useState<string | null>(null)
  const programId = (tool.startsWith('account:') ? agent.provider : tool) as SetupToolId

  const read = useCallback(async (): Promise<boolean> => {
    try {
      const r = await api!.setupAuth(tool)
      setAuth(r)
      return r.ok
    } catch {
      return false
    }
  }, [tool])

  useEffect(() => {
    void read()
  }, [read])

  useEffect(() => {
    if (phase !== 'waiting') return
    const tick = () =>
      void read().then((ok) => {
        if (!ok) return
        setPhase('idle')
        onConnected()
      })
    const id = window.setInterval(tick, 4000)
    window.addEventListener('focus', tick)
    return () => {
      window.clearInterval(id)
      window.removeEventListener('focus', tick)
    }
  }, [phase, read, onConnected])

  async function start(): Promise<void> {
    const a = api!
    setError(null)
    try {
      setPhase('installing')
      const tools: SetupTool[] = await a.setupDetect()
      const me = tools.find((x) => x.id === programId)
      if (me && !me.installed) {
        if (!me.canInstall) throw new Error(t('{name} se instala desde su web: {url}', { name: agent.name, url: me.url }))
        const need = me.needs ? tools.find((x) => x.id === me.needs && !x.installed) : undefined
        for (const item of installOrder([...(need ? [need] : []), me])) {
          const r = await a.setupInstall(item.id)
          if (!r.ok) throw new Error(r.message)
        }
      }
      if (await read()) {
        setPhase('idle')
        return onConnected()
      }
      await a.setupLogin(tool)
      setPhase('waiting')
    } catch (e) {
      setError(errorText(e))
      setPhase('idle')
    }
  }

  if (auth?.ok) return <p className={s.ok}><CircleCheck size={14} aria-hidden="true" /> {auth.detail || t('Conectado con tu cuenta.')}</p>
  return (
    <div className={s.stack}>
      {error && <p className={s.bad}>{error}</p>}
      <p className={s.muted}>
        {phase === 'waiting'
          ? t('Se abrió una ventana para iniciar sesión. Entra con tu cuenta allí; esto se actualiza solo.')
          : t('Si falta su programa, kywai lo instala. Luego se abre una ventana guiada para entrar con tu cuenta.')}
      </p>
      <div>
        <button type="button" className={cx(u.btn, u.btnSm, u.btnPrimary)} disabled={phase !== 'idle'} onClick={() => void start()}>
          {phase === 'idle' ? <LogIn size={13} aria-hidden="true" /> : <LoaderCircle size={13} className={u.spin} aria-hidden="true" />}
          {phase === 'installing' ? t('Instalando…') : phase === 'waiting' ? t('Esperando…') : t('Iniciar sesión')}
        </button>
      </div>
    </div>
  )
}

/** Lo que se cuenta si no se pudo conectar Hermes con esa dirección. */
function hermesEndpointError(r: Extract<HermesEndpointResult, { ok: false }>, kind: HermesEndpointKind, cloud = false, noKey = false): string {
  // kywai cloud, OmniRoute del espacio (lo normal en la nube): no hay clave que pedir; lo que falta es conectar una suscripción.
  if (cloud && kind === 'omniroute') {
    if (r.reason === 'empty') return t('Tu OmniRoute del espacio aún no tiene tu Claude ni tu ChatGPT: conéctalos con los botones de arriba y pulsa «Comprobar ahora».')
    if (r.reason === 'offline') return t('El OmniRoute de tu espacio no arrancó. Vuelve a probar en un momento.')
  }
  if (r.reason === 'auth' && noKey) {
    return kind === 'omniroute'
      ? t('OmniRoute pide una clave: en su panel ve a «Endpoints» (o «API Keys»), crea una, cópiala y pégala abajo.')
      : t('Ese servicio pide una clave: pégala abajo.')
  }
  if (kind === 'kywai') {
    if (r.reason === 'cuenta') return t('Para usar créditos kywai, entra con tu cuenta kywai (Ajustes → Cuenta kywai).')
    if (r.reason === 'plan') return t('Los créditos kywai para IAs son para cuentas con un plan de kywai Cloud activo. Elige uno en Mi cuenta → Plan.')
    if (r.reason === 'prueba') return t('Los créditos kywai para Hermes están en prueba y aún no están abiertos para tu cuenta.')
    return t('No se pudo llegar a los créditos kywai. Vuelve a probar en un momento.')
  }
  if (r.reason === 'key') return t('Esa clave no parece correcta. Cópiala entera y pégala de nuevo.')
  if (r.reason === 'url') return t('Esa dirección no es válida. Escríbela como https://servidor/v1.')
  if (r.reason === 'auth') return t('No aceptó esa clave. Revisa que sea la de ese servicio.')
  if (r.reason === 'offline') {
    return kind === 'omniroute' ? t('OmniRoute no responde en esa dirección. ¿Está abierto?') : t('No responde en esa dirección. Revisa que esté encendido y se pueda llegar a él.')
  }
  if (r.reason === 'empty') {
    return kind === 'omniroute' ? t('OmniRoute aún no tiene ningún proveedor conectado: conecta uno en su panel y vuelve aquí.') : t('Contesta, pero no ofrece ningún modelo.')
  }
  return t('Esa dirección no parece compatible con la API de OpenAI (no da su lista de modelos).')
}

/** Cómo llegar al OmniRoute de este equipo: el de la app del servidor o, con kywai cloud, el de la app conectada. */
function omniRouteBackend(cloud: boolean): { state: () => Promise<(OmniRouteState & { lending?: boolean }) | null>; prepare: () => Promise<OmniRoutePrepared> } | null {
  if (!cloud) {
    const a = api
    return a?.omniRouteState && a.prepareOmniRoute && enEsteEquipo ? { state: () => a.omniRouteState!(), prepare: () => a.prepareOmniRoute!() } : null
  }
  const c = clientBridge()
  return c?.omniRouteState && c.prepareOmniRoute ? { state: () => c.omniRouteState!(), prepare: () => c.prepareOmniRoute!() } : null
}

/**
 * OmniRoute sin terminal: «Instalar y preparar OmniRoute» (lo instala, le pone una contraseña segura y lo enciende) y
 * después dos pasos: conectar un proveedor en su panel y volver aquí, donde kywai lo comprueba solo y deja Hermes listo.
 * Con kywai cloud se hace en la app de tu equipo, que lo presta al espacio.
 */
function OmniRouteHelper({ cloud, busy, onCheck }: { cloud: boolean; busy: boolean; onCheck: () => void }) {
  const backend = omniRouteBackend(cloud)
  const [state, setState] = useState<(OmniRouteState & { lending?: boolean }) | null>(null)
  const [preparing, setPreparing] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [panelOpened, setPanelOpened] = useState(false)
  const [copied, setCopied] = useState(false)
  const checkRef = useRef(onCheck)
  checkRef.current = onCheck

  useEffect(() => {
    let alive = true
    void backend?.state().then((st) => alive && setState(st), () => undefined)
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cloud])

  // Al volver del panel de OmniRoute a kywai, se comprueba solo.
  useEffect(() => {
    if (!panelOpened) return
    const back = (): void => checkRef.current()
    window.addEventListener('focus', back)
    return () => window.removeEventListener('focus', back)
  }, [panelOpened])

  if (!backend) {
    return cloud ? <p className={s.muted}>{t('¿OmniRoute en tu equipo? Abre la app de kywai en tu equipo (conectada a kywai cloud) y vuelve a esta ventana: desde allí se instala y se presta a la nube.')}</p> : null
  }
  if (!state) return null

  async function prepare(): Promise<void> {
    if (!backend || preparing) return
    setPreparing(true)
    setMessage(null)
    try {
      const r = await backend.prepare()
      if (!r.cancelled) setMessage(r.ok ? null : r.message)
      if (r.state) setState((old) => ({ ...old, ...r.state! }))
      else setState(await backend.state())
    } catch (err) {
      setMessage(errorText(err))
    } finally {
      setPreparing(false)
    }
  }

  if (!state.installed || !state.running) {
    return (
      <div className={s.stack}>
        <p className={s.muted}>
          {state.installed
            ? t('OmniRoute está instalado pero apagado. kywai lo enciende y, desde ahora, lo enciende solo cada vez que abras kywai.')
            : cloud
              ? t('kywai instala OmniRoute en este equipo, le pone una contraseña segura, lo enciende y lo presta a tu kywai cloud. Tus suscripciones y claves no salen de aquí.')
              : t('kywai instala OmniRoute en este equipo, le pone una contraseña segura y lo enciende. Desde ahora se enciende solo cada vez que abras kywai.')}
        </p>
        {message && <p className={s.bad}>{message}</p>}
        <div className={s.inline}>
          <button type="button" className={cx(u.btn, u.btnSm, u.btnPrimary)} disabled={preparing} onClick={() => void prepare()}>
            {preparing ? <LoaderCircle size={13} className={u.spin} aria-hidden="true" /> : <Play size={13} aria-hidden="true" />}
            {preparing ? t('Preparando… (puede tardar unos minutos)') : state.installed ? t('Encender OmniRoute') : t('Instalar y preparar OmniRoute')}
          </button>
        </div>
      </div>
    )
  }

  return (
    <ol className={s.steps}>
      <li>
        {t('Conecta un proveedor en su panel (una suscripción o una clave).')}{' '}
        <button
          type="button"
          className={cx(u.btn, u.btnSm)}
          onClick={() => {
            setPanelOpened(true)
            void api?.openExternal(state.panelUrl)
          }}
        >
          <ExternalLink size={13} aria-hidden="true" /> {t('Abrir el panel')}
        </button>
        {state.password && (
          <>
            {' '}
            {t('Contraseña:')} <code className={s.code}>{state.password}</code>
            <button
              type="button"
              className={cx(u.iconBtn, s.copy)}
              title={t('Copiar la contraseña')}
              aria-label={t('Copiar la contraseña')}
              onClick={() => void navigator.clipboard?.writeText(state.password!).then(() => setCopied(true), () => undefined)}
            >
              <IconSwap k={copied ? 'ok' : 'copy'} pulse={copied}>{copied ? <CircleCheck size={13} /> : <Copy size={13} />}</IconSwap>
            </button>
          </>
        )}
      </li>
      <li>
        {t('Vuelve aquí: kywai lo comprueba solo y deja Hermes listo.')}{' '}
        <button type="button" className={cx(u.btn, u.btnSm, u.btnGhost)} disabled={busy} onClick={() => onCheck()}>
          {busy && <LoaderCircle size={13} className={u.spin} aria-hidden="true" />} {t('Comprobar ahora')}
        </button>
      </li>
      {cloud && state.lending === false && <li className={s.stepPlain}>{t('Enciende «Conectar kywai cloud con este PC» en ⚙ → Ajustes para que llegue a la nube.')}</li>}
    </ol>
  )
}

/**
 * kywai cloud, Hermes → OmniRoute: el OmniRoute del ESPACIO (viene en su imagen, siempre encendido, no se instala en tu
 * ordenador). Tu Claude o tu ChatGPT se conectan en Mi cuenta; al volver, «Comprobar ahora» deja Hermes con él.
 */
function SpaceOmniRoute({ busy, onCheck }: { busy: boolean; onCheck: () => void }) {
  // El panel real de OmniRoute (proveedores, reglas, claves…): solo la app de escritorio puede abrirlo, por un túnel privado.
  const openPanel = clientBridge()?.openOmniRoutePanel
  const [opening, setOpening] = useState(false)
  const [panelError, setPanelError] = useState<string | null>(null)

  async function showPanel(): Promise<void> {
    if (!openPanel || opening) return
    setOpening(true)
    setPanelError(null)
    try {
      const r = await openPanel()
      if (!r.ok) setPanelError(r.message || t('No se pudo abrir el panel de OmniRoute.'))
    } catch {
      setPanelError(t('No se pudo abrir el panel de OmniRoute.'))
    } finally {
      setOpening(false)
    }
  }

  return (
    <div className={s.stack}>
      <p className={s.muted}>
        {t('Tu espacio ya trae su propio OmniRoute, instalado y siempre encendido: Hermes trabaja con él aunque tu ordenador esté apagado. Conecta ahí tu suscripción de Claude o de ChatGPT y pulsa «Comprobar ahora».')}
      </p>
      <div className={s.inline}>
        <button type="button" className={cx(u.btn, u.btnSm)} onClick={() => void api?.openExternal(SPACE_OMNIROUTE_LOGIN('claude'))}>
          <ExternalLink size={13} aria-hidden="true" /> {t('Conectar mi {provider}', { provider: 'Claude' })}
        </button>
        <button type="button" className={cx(u.btn, u.btnSm)} onClick={() => void api?.openExternal(SPACE_OMNIROUTE_LOGIN('codex'))}>
          <ExternalLink size={13} aria-hidden="true" /> {t('Conectar mi {provider}', { provider: 'ChatGPT' })}
        </button>
        <button type="button" className={cx(u.btn, u.btnSm, u.btnPrimary)} disabled={busy} onClick={() => onCheck()}>
          {busy && <LoaderCircle size={13} className={u.spin} aria-hidden="true" />} {busy ? t('Comprobando…') : t('Comprobar ahora')}
        </button>
      </div>
      <div className={s.inline}>
        {openPanel ? (
          <button type="button" className={cx(u.btn, u.btnSm)} disabled={opening} onClick={() => void showPanel()}>
            {opening ? <LoaderCircle size={13} className={u.spin} aria-hidden="true" /> : <ExternalLink size={13} aria-hidden="true" />} {opening ? t('Abriendo el panel…') : t('Abrir el panel de OmniRoute')}
          </button>
        ) : (
          // En el navegador: Mi cuenta lo abre en su propia dirección, sin la app de escritorio ni tu ordenador.
          <button type="button" className={cx(u.btn, u.btnSm)} onClick={() => void api?.openExternal(SPACE_OMNIROUTE_PANEL)}>
            <ExternalLink size={13} aria-hidden="true" /> {t('Abrir el panel de OmniRoute')}
          </button>
        )}
      </div>
      {panelError && <p className={s.bad}>{panelError}</p>}
    </div>
  )
}

/**
 * Hermes con OpenRouter, OmniRoute u otra dirección compatible con OpenAI. Se comprueba pidiendo la lista de modelos,
 * kywai lo deja configurado en Hermes con el modelo automático y después lo prueba de verdad («Probar»).
 */
function HermesConnect({ agent, cloud, onConnected }: { agent: AgentConfig; cloud: CloudAgentSetup | null; onConnected: () => void }) {
  const current: HermesEndpointKind =
    agent.modelProvider === 'omniroute' ? 'omniroute' : agent.modelProvider === 'kywai-propio' ? 'custom' : agent.modelProvider === 'kywai-creditos' ? 'kywai' : 'openrouter'
  const [kind, setKind] = useState<HermesEndpointKind>(current)
  // «Créditos kywai» (IAs con créditos): solo se enseña si el portal lo deja usar a esta cuenta (en prueba, solo administración).
  const [ia, setIa] = useState<KywaiIaInfo | null>(null)
  useEffect(() => {
    let alive = true
    void (api?.getKywaiIa?.() ?? Promise.resolve(null)).catch(() => null).then((i) => { if (alive) setIa(i) })
    return () => { alive = false }
  }, [])
  const [url, setUrl] = useState(cloud ? '' : OMNIROUTE_LOCAL)
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<HermesEndpointResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [triedWithoutKey, setTriedWithoutKey] = useState(false)
  // kywai cloud: «OmniRoute» es siempre el del espacio, nunca el de tu ordenador (29 nov 2026).
  const spaceMode = kind === 'omniroute' && !!cloud
  const options: Array<{ id: HermesEndpointKind; label: string }> = [
    { id: 'openrouter', label: 'OpenRouter' },
    { id: 'omniroute', label: 'OmniRoute' },
    { id: 'custom', label: t('Otra dirección') },
    ...(ia?.allowed || current === 'kywai' ? [{ id: 'kywai' as const, label: t('Créditos kywai') }] : [])
  ]

  function choose(next: HermesEndpointKind): void {
    setKind(next)
    setResult(null)
    setError(null)
    setUrl(next === 'omniroute' && !cloud ? OMNIROUTE_LOCAL : '')
  }

  async function save(e: FormEvent): Promise<void> {
    e.preventDefault()
    await connect(url.trim(), key.trim())
  }

  async function connect(address: string, secret: string): Promise<void> {
    const a = api
    if (!a?.connectHermesEndpoint || busy) return
    setBusy(true)
    setError(null)
    setResult(null)
    setTriedWithoutKey(!secret)
    try {
      const r = await a.connectHermesEndpoint(agent.id, kind, address, secret)
      setResult(r)
      if (r.ok) {
        setKey('')
        onConnected()
      }
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={s.stack}>
      <div className={s.tabs} role="tablist" aria-label={t('Proveedor de modelos de Hermes')}>
        {options.map((o) => (
          <button key={o.id} type="button" role="tab" aria-selected={kind === o.id} className={cx(s.tab, kind === o.id && s.tabOn)} onClick={() => choose(o.id)}>
            {o.label}
          </button>
        ))}
      </div>
      {kind === 'kywai' ? (
        <KywaiCredits ia={ia} active={current === 'kywai'} busy={busy} result={result} error={error} onUse={() => void connect('', '')} />
      ) : kind === 'openrouter' && cloud?.key ? (
        <CloudKey agentId={agent.id} info={cloud.key} saved={cloud.keySaved} onConnected={onConnected} />
      ) : (
        <form className={s.stack} onSubmit={(e) => void save(e)}>
          {spaceMode && <SpaceOmniRoute busy={busy} onCheck={() => void connect('', '')} />}
          {kind === 'omniroute' && !spaceMode && <OmniRouteHelper cloud={!!cloud} busy={busy} onCheck={() => void connect('', '')} />}
          {kind === 'omniroute' && !spaceMode && (
            <p className={s.muted}>
              {cloud
                ? t('¿Tu OmniRoute está en otra dirección pública? Escríbela aquí (protégela con una contraseña) con la clave que creaste en su panel.')
                : t('¿Lo tienes en otra dirección o le pusiste una clave (panel → Endpoints)? Escríbelas aquí.')}
            </p>
          )}
          {kind === 'custom' && <p className={s.muted}>{t('Cualquier servicio compatible con la API de OpenAI (LiteLLM, vLLM, un servidor propio…): su dirección y su clave, si la pide.')}</p>}
          {result?.ok && (
            <p className={s.ok}>
              <CircleCheck size={14} aria-hidden="true" /> {t('Conectado: usa {model} ({count} modelos disponibles). Ahora se prueba.', { model: result.model, count: result.models })}
            </p>
          )}
          {result && !result.ok && <p className={s.bad}>{hermesEndpointError(result, kind, !!cloud, triedWithoutKey)}</p>}
          {error && <p className={s.bad}>{error}</p>}
          {kind !== 'openrouter' && !spaceMode && (
            <div className={s.inline}>
              <input
                className={s.input}
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder={kind === 'omniroute' ? (cloud ? 'https://omniroute.tu-dominio.com/v1' : OMNIROUTE_LOCAL) : 'https://servidor/v1'}
                aria-label={t('Dirección')}
                autoComplete="off"
                spellCheck={false}
              />
            </div>
          )}
          {!spaceMode && <div className={s.inline}>
            <input
              className={s.input}
              type="password"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder={kind === 'openrouter' ? t('Pega aquí {label}', { label: t('la clave de OpenRouter') }) : kind === 'omniroute' ? t('Pega aquí {label}', { label: t('la clave de OmniRoute') }) : t('Su clave (si la pide)')}
              aria-label={t('Clave de API')}
              autoComplete="off"
            />
            <button type="submit" className={cx(u.btn, u.btnSm, u.btnPrimary)} disabled={busy || (kind === 'openrouter' ? !key.trim() : !url.trim())}>
              {busy && <LoaderCircle size={13} className={u.spin} aria-hidden="true" />}
              {busy ? t('Comprobando…') : t('Guardar y probar')}
            </button>
          </div>}
          {kind === 'openrouter' && (
            <button type="button" className={s.linkBtn} onClick={() => void api?.openExternal(OPENROUTER_KEY_URL)}>
              <ExternalLink size={12} aria-hidden="true" /> {t('¿No tienes una? Consíguela aquí')}
            </button>
          )}
          {kind === 'omniroute' && !spaceMode && (
            <button type="button" className={s.linkBtn} onClick={() => void api?.openExternal(OMNIROUTE_REPO)}>
              <ExternalLink size={12} aria-hidden="true" /> {t('Qué es OmniRoute')}
            </button>
          )}
        </form>
      )}
    </div>
  )
}

const KYWAI_IA_NOMBRES: Record<KywaiIaNivel['id'], { nivel: string; para: string }> = {
  'kywai/rapido': { nivel: 'Rápido', para: 'Tareas fáciles: respuestas cortas, ideas, resúmenes.' },
  'kywai/equilibrado': { nivel: 'Equilibrado', para: 'Lo normal: textos, publicaciones y la mayoría del trabajo.' },
  'kywai/maximo': { nivel: 'Máximo', para: 'Lo difícil: planes, campañas largas y trabajos con muchos pasos.' }
}

/** Nombre corto del modelo para la gente: «anthropic/claude-sonnet-5.5» → «Claude Sonnet 5.5». */
function kywaiIaModelo(id: string): string {
  const name = id.split('/').pop() ?? id
  return name.replace(/-\d{4}$/, '').split('-').map((w) => (/^\d/.test(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(' ')
}

/**
 * Hermes con créditos kywai: sin cuenta ni clave propia. Enseña lo que gasta cada nivel cada 10 mensajes (estimado
 * con precios de lista hasta que hay medidas reales; luego, la media de los últimos 30 días).
 */
function KywaiCredits({ ia, active, busy, result, error, onUse }: {
  ia: KywaiIaInfo | null; active: boolean; busy: boolean; result: HermesEndpointResult | null; error: string | null; onUse: () => void
}) {
  const fmt = (n: number): string => n.toLocaleString(undefined, { maximumFractionDigits: n < 10 ? 1 : 0 })
  return (
    <div className={s.stack}>
      <p className={s.muted}>{t('Usa Hermes sin cuenta ni clave propia: kywai pone la IA y lo pagas con tus créditos, solo por lo que uses. Hermes elige el nivel según lo difícil que sea cada tarea.')}</p>
      {ia && ia.niveles.length > 0 && (
        <ul className={s.stack} aria-label={t('Lo que gasta cada nivel')}>
          {ia.niveles.map((n) => (
            <li key={n.id} className={s.note}>
              <strong>{t(KYWAI_IA_NOMBRES[n.id].nivel)}</strong> · {kywaiIaModelo(n.modelo)} · {t('≈ {n} créditos cada 10 mensajes', { n: fmt(n.creditosPor10) })}
              {n.fuente === 'estimado' ? ` (${t('estimado')})` : ` (${t('medido')})`}
              <br />
              <span className={s.muted}>{t(KYWAI_IA_NOMBRES[n.id].para)}</span>
            </li>
          ))}
        </ul>
      )}
      {ia && <p className={s.muted}>{t('Tienes {n} créditos. Un mensaje largo o con archivos gasta más; uno corto, menos.', { n: fmt(ia.credits) })}</p>}
      {result?.ok && (
        <p className={s.ok}>
          <CircleCheck size={14} aria-hidden="true" /> {t('Listo: Hermes ya usa tus créditos kywai. Ahora se prueba.')}
        </p>
      )}
      {result && !result.ok && <p className={s.bad}>{hermesEndpointError(result, 'kywai')}</p>}
      {error && <p className={s.bad}>{error}</p>}
      <div className={s.inline}>
        <button type="button" className={cx(u.btn, u.btnSm, u.btnPrimary)} disabled={busy} onClick={onUse}>
          {busy && <LoaderCircle size={13} className={u.spin} aria-hidden="true" />}
          {busy ? t('Comprobando…') : active ? t('Volver a comprobar') : t('Usar mis créditos kywai')}
        </button>
      </div>
    </div>
  )
}

/** App del equipo servidor: la clave se guarda cifrada en este equipo (nunca viaja por el acceso web). */
function ServerKey({ agent, gemini, info, onConnected }: { agent: AgentConfig; gemini: boolean; info: { label: string; url: string } | null; onConnected: () => void }) {
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<SetupAuth | null>(null)
  const [error, setError] = useState<string | null>(null)
  const what = gemini ? t('la clave de Google AI Studio (gratis)') : info ? t(info.label) : t('su clave de API')
  const url = gemini ? GEMINI_KEY_URL : info?.url

  async function save(e: FormEvent): Promise<void> {
    e.preventDefault()
    const a = api
    if (!a || !key.trim() || busy) return
    setBusy(true)
    setError(null)
    try {
      const r = gemini ? await a.setupGeminiKey(key.trim(), agent.accountId ? agent.id : undefined) : await a.setAgentKey(agent.id, key.trim())
      setResult(r)
      if (r.ok) {
        setKey('')
        onConnected()
      }
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className={s.stack} onSubmit={(e) => void save(e)}>
      {result?.ok && <p className={s.ok}><CircleCheck size={14} aria-hidden="true" /> {t('Clave guardada.')}</p>}
      {result && !result.ok && <p className={s.bad}>{result.detail}</p>}
      {error && <p className={s.bad}>{error}</p>}
      <div className={s.inline}>
        <input className={s.input} type="password" value={key} onChange={(e) => setKey(e.target.value)} placeholder={t('Pega aquí {label}', { label: what })} aria-label={what} autoComplete="off" />
        <button type="submit" className={cx(u.btn, u.btnSm, u.btnPrimary)} disabled={!key.trim() || busy}>
          {busy && <LoaderCircle size={13} className={u.spin} aria-hidden="true" />}
          {t('Guardar y probar')}
        </button>
      </div>
      {url && (
        <button type="button" className={s.linkBtn} onClick={() => void api?.openExternal(url)}>
          <ExternalLink size={12} aria-hidden="true" /> {t('¿No tienes una? Consíguela aquí')}
        </button>
      )}
    </form>
  )
}

/** Qué servicio es una dirección guardada (para abrir la pestaña tal y como quedó). */
function presetOfUrl(url: string | undefined): EndpointPreset {
  const hit = (Object.keys(ENDPOINT_PRESETS) as Array<keyof typeof ENDPOINT_PRESETS>).find((k) => ENDPOINT_PRESETS[k].url === url)
  return hit ?? (url ? 'custom' : 'openrouter')
}

function endpointError(r: Exclude<EndpointModels, { ok: true }>, kind: EndpointPreset): string {
  if (r.reason === 'auth') return t('Esa dirección no aceptó la clave. Revísala y vuelve a buscar.')
  if (r.reason === 'empty') return kind === 'omniroute' ? t('OmniRoute responde, pero aún no tiene modelos: conecta un proveedor en su panel.') : t('Esa dirección responde, pero no tiene modelos.')
  if (r.reason === 'offline') {
    if (kind === 'ollama') return t('No se encuentra Ollama en este equipo. Ábrelo y vuelve a buscar.')
    if (kind === 'omniroute') return t('No se encuentra OmniRoute encendido. Ábrelo y vuelve a buscar.')
    return t('No responde esa dirección. Revisa que esté bien escrita y encendida.')
  }
  return t('Esa dirección no parece compatible con OpenAI (debe terminar en /v1).')
}

/**
 * «Otra dirección»: el agente de terminal (Aider, Qwen Code, Goose, gptme) con cualquier servicio compatible con
 * OpenAI, como Hermes: OpenRouter, OmniRoute, el Ollama de este equipo o una dirección propia. Se buscan sus modelos,
 * se elige uno y se guarda (la clave, cifrada, nunca vuelve a la pantalla).
 */
function EndpointConnect({ agent, cloud, onConnected }: { agent: AgentConfig; cloud: boolean; onConnected: () => void }) {
  const current = agent.cli?.endpoint
  const [kind, setKind] = useState<EndpointPreset>(() => {
    const k = presetOfUrl(current)
    return cloud && (k === 'omniroute' || k === 'ollama') ? 'custom' : k
  })
  const [url, setUrl] = useState(current ?? ENDPOINT_PRESETS.openrouter.url)
  const [key, setKey] = useState('')
  const [models, setModels] = useState<string[] | null>(null)
  const [model, setModel] = useState(current ? (agent.modelLabel ?? '') : '')
  const [busy, setBusy] = useState<'models' | 'save' | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  // En la nube, Ollama y OmniRoute de tu equipo no se alcanzan por una dirección (127.0.0.1 sería el propio espacio):
  // Ollama llega por «Prestar modelos»; OmniRoute, por su propia dirección pública si la tiene («Otra dirección»).
  const kinds: EndpointPreset[] = cloud ? ['openrouter', 'custom'] : ['openrouter', 'omniroute', 'ollama', 'custom']
  const keySaved = !!current && !!agent.cli?.apiKey && normalizeEndpoint(url) === current
  const needsKey = kind === 'openrouter' && !keySaved
  const keyUrl = kind === 'openrouter' ? ENDPOINT_PRESETS.openrouter.keyUrl : undefined

  function choose(next: EndpointPreset): void {
    setKind(next)
    setModels(null)
    setMsg(null)
    if (next !== 'custom') setUrl(ENDPOINT_PRESETS[next].url)
    else if (url === ENDPOINT_PRESETS[kind as keyof typeof ENDPOINT_PRESETS]?.url) setUrl('')
  }

  async function search(): Promise<void> {
    const a = api
    if (!a?.agentEndpointModels || busy) return
    if (!normalizeEndpoint(url)) {
      setMsg({ ok: false, text: t('Esa dirección no parece compatible con OpenAI (debe terminar en /v1).') })
      return
    }
    setBusy('models')
    setMsg(null)
    try {
      const r = await a.agentEndpointModels(agent.id, url.trim(), key.trim())
      if (r.ok) {
        setModels(r.models)
        if (!model || !r.models.includes(model)) setModel(pickEndpointModel(r.models))
      } else {
        setModels(null)
        setMsg({ ok: false, text: endpointError(r, kind) })
      }
    } catch (e) {
      setMsg({ ok: false, text: errorText(e) })
    } finally {
      setBusy(null)
    }
  }

  async function save(e: FormEvent): Promise<void> {
    e.preventDefault()
    const a = api
    if (!a?.setAgentEndpoint || busy || !model.trim()) return
    setBusy('save')
    setMsg(null)
    try {
      await a.setAgentEndpoint(agent.id, url.trim(), key.trim(), model.trim())
      setKey('')
      setMsg({ ok: true, text: t('Guardado: {name} usa {model} por esa dirección.', { name: agent.name, model: model.trim() }) })
      onConnected()
    } catch (err) {
      setMsg({ ok: false, text: errorText(err) })
    } finally {
      setBusy(null)
    }
  }

  const presetLabel = (k: EndpointPreset): string =>
    k === 'openrouter' ? 'OpenRouter' : k === 'omniroute' ? 'OmniRoute' : k === 'ollama' ? t('Ollama de este equipo') : t('Otra dirección')

  return (
    <form className={s.stack} onSubmit={(e) => void save(e)}>
      <p className={s.muted}>{t('Cualquier servicio compatible con OpenAI: OpenRouter, OmniRoute, un modelo de tu equipo o tu propia dirección.')}</p>
      {current && !msg && <p className={s.ok}><CircleCheck size={14} aria-hidden="true" /> {t('Ahora usa {model} en {url}.', { model: agent.modelLabel || agent.model || '', url: current })}</p>}
      <div className={s.inline}>
        <select className={s.input} value={kind} onChange={(e) => choose(e.target.value as EndpointPreset)} aria-label={t('Servicio')}>
          {kinds.map((k) => (
            <option key={k} value={k}>
              {presetLabel(k)}
            </option>
          ))}
        </select>
      </div>
      {kind === 'omniroute' && <p className={s.muted}>{t('La pasarela de OmniRoute de este equipo. Sus claves salen de su panel («Endpoints»); si no pide clave, déjala vacía.')}</p>}
      {kind === 'ollama' && <p className={s.muted}>{t('Ollama abierto en este equipo, sin clave. Para LM Studio, cambia el puerto a 1234.')}</p>}
      <input
        className={s.input}
        value={url}
        onChange={(e) => {
          setUrl(e.target.value)
          setModels(null)
        }}
        placeholder="https://…/v1"
        aria-label={t('Dirección')}
        autoComplete="off"
        spellCheck={false}
        readOnly={kind === 'openrouter'}
      />
      <input
        className={s.input}
        type="password"
        value={key}
        onChange={(e) => setKey(e.target.value)}
        placeholder={keySaved ? t('Clave guardada. Pega otra solo si quieres cambiarla.') : needsKey ? t('Pega aquí {label}', { label: t('la clave de OpenRouter') }) : t('Clave (si la pide)')}
        aria-label={t('Clave')}
        autoComplete="off"
      />
      <div className={s.inline}>
        <button type="button" className={cx(u.btn, u.btnSm)} disabled={!!busy || !url.trim() || (needsKey && !key.trim())} onClick={() => void search()}>
          {busy === 'models' ? <LoaderCircle size={13} className={u.spin} aria-hidden="true" /> : <Search size={13} aria-hidden="true" />}
          {t('Buscar modelos')}
        </button>
        {keyUrl && (
          <button type="button" className={s.linkBtn} onClick={() => void api?.openExternal(keyUrl)}>
            <ExternalLink size={12} aria-hidden="true" /> {t('¿No tienes una? Consíguela aquí')}
          </button>
        )}
      </div>
      {(models || current) && (
        <div className={s.inline}>
          {models && models.length > 0 ? (
            <select className={s.input} value={model} onChange={(e) => setModel(e.target.value)} aria-label={t('Modelo')}>
              {!models.includes(model) && model && <option value={model}>{model}</option>}
              {models.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          ) : (
            <input className={s.input} value={model} onChange={(e) => setModel(e.target.value)} placeholder={t('Modelo')} aria-label={t('Modelo')} autoComplete="off" spellCheck={false} />
          )}
          <button type="submit" className={cx(u.btn, u.btnSm, u.btnPrimary)} disabled={!!busy || !model.trim() || (needsKey && !key.trim())}>
            {busy === 'save' && <LoaderCircle size={13} className={u.spin} aria-hidden="true" />}
            {t('Guardar y probar')}
          </button>
        </div>
      )}
      {msg && <p className={msg.ok ? s.ok : s.bad}>{msg.text}</p>}
    </form>
  )
}

/** El modelo de las tareas normales: de la lista si el programa tiene varios; uno a medida si es de terminal. */
export function ModelPicker({ agent }: { agent: AgentConfig }) {
  const [options, setOptions] = useState<ModelOption[] | null>(null)
  const [typed, setTyped] = useState(agent.model ?? '')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    let alive = true
    api?.listModelOptions(agent.id).then(
      (o) => alive && setOptions(o),
      () => alive && setOptions([])
    )
    return () => {
      alive = false
    }
  }, [agent.id])

  async function save(model: string): Promise<void> {
    if (!api) return
    const label = options?.find((o) => o.id === model)?.label ?? model
    setMsg(null)
    try {
      await saveAgentModel(agent, model, label)
      setMsg({ ok: true, text: t('Guardado.') })
    } catch (e) {
      setMsg({ ok: false, text: errorText(e) })
    }
  }

  // El Agente kywai usa el modelo que sirve kywai: no se elige.
  if (agent.provider === 'kywai') return <p className={s.muted}>{t('Usa el modelo de kywai ({model}); desde aquí no se cambia.', { model: agent.modelLabel || agent.model })}</p>
  if (options === null) return <p className={s.muted}><LoaderCircle size={13} className={u.spin} aria-hidden="true" /> {t('Comprobando…')}</p>
  const list = [...options]
  if (agent.model && !list.some((o) => o.id === agent.model)) list.unshift({ id: agent.model, label: agent.modelLabel || agent.model })
  const isCli = agent.provider === 'cli'
  // Un programa que no deja elegir el modelo al lanzarlo (OpenHands usa el de su cuenta): no se pide escribirlo.
  if (isCli && list.length <= 1 && !agent.cli?.modelArgs?.length) {
    return <p className={s.muted}>{t('Usa el modelo que tengas elegido en tu cuenta de {name}; desde aquí no se cambia.', { name: agent.name })}</p>
  }
  return (
    <div className={s.stack}>
      {list.length > 1 ? (
        <select className={s.input} value={agent.model ?? ''} onChange={(e) => void save(e.target.value)} aria-label={t('Modelo')}>
          {!agent.model && <option value="">{t('El de su programa')}</option>}
          {list.map((o) => (
            <option key={o.id} value={o.id}>
              {modelText(o)}
            </option>
          ))}
        </select>
      ) : isCli ? (
        <form
          className={s.inline}
          onSubmit={(e) => {
            e.preventDefault()
            if (typed.trim() !== (agent.model ?? '')) void save(typed.trim())
          }}
        >
          <input className={s.input} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={t('El de su programa')} aria-label={t('Modelo')} autoComplete="off" spellCheck={false} />
          <button type="submit" className={cx(u.btn, u.btnSm)} disabled={typed.trim() === (agent.model ?? '')}>
            {t('Guardar')}
          </button>
        </form>
      ) : (
        <p className={s.muted}>{list[0] ? list[0].label : t('El de su programa')}</p>
      )}
      <p className={s.muted}>{isCli ? t('Escríbelo como lo pide su programa (por ejemplo, el nombre del modelo en OpenRouter). Vacío: el que traiga por defecto.') : t('Se usa en las tareas normales; el planificador puede elegir otro más ligero o más fuerte.')}</p>
      {msg && <p className={msg.ok ? s.ok : s.bad}>{msg.text}</p>}
    </div>
  )
}

/**
 * «Quitar cuenta o clave»: en kywai cloud borra la clave y la sesión que dejó su inicio de sesión en el espacio (y lo
 * desactiva si hay otros que trabajen); en la app del servidor borra la clave guardada. El agente sigue en el equipo.
 */
function Forget({ agent, cloud, onForgot }: { agent: AgentConfig; cloud: boolean; onForgot: () => void }) {
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function forget(): Promise<void> {
    const a = api
    if (!a || busy) return
    setBusy(true)
    setError(null)
    try {
      if (cloud) {
        const r = await a.cloudAgentForget!(agent.id)
        setDone(r.disabled ? t('Quitadas. {name} sigue en tu equipo, desactivado, hasta que le pongas otra.', { name: agent.name }) : t('Quitadas. {name} sigue en tu equipo hasta que le pongas otra.', { name: agent.name }))
      } else {
        await a.setAgentKey(agent.id, '')
        setDone(t('Quitadas. {name} sigue en tu equipo hasta que le pongas otra.', { name: agent.name }))
      }
      setConfirm(false)
      onForgot()
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={s.forget}>
      {done && <p className={s.muted}>{done}</p>}
      {error && <p className={s.bad}>{error}</p>}
      {confirm ? (
        <div className={s.forgetAsk}>
          <p>{t('Se borran la clave y la sesión que kywai guardó para {name}. Si entraste con tu cuenta, puedes retirarle el acceso también desde la web del proveedor.', { name: agent.name })}</p>
          <div className={s.inline}>
            <button type="button" className={cx(u.btn, u.btnSm, s.danger)} disabled={busy} onClick={() => void forget()}>
              {busy ? <LoaderCircle size={13} className={u.spin} aria-hidden="true" /> : <Trash2 size={13} aria-hidden="true" />}
              {t('Sí, quitarlas')}
            </button>
            <button type="button" className={cx(u.btn, u.btnSm, u.btnGhost)} onClick={() => setConfirm(false)}>
              {t('Cancelar')}
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className={s.forgetBtn} onClick={() => setConfirm(true)}>
          <Trash2 size={12} aria-hidden="true" /> {t('Quitar cuenta o clave')}
        </button>
      )}
    </div>
  )
}
