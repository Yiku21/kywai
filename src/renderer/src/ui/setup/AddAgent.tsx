import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { BadgeCheck, ChevronDown, Cloud, Cpu, ExternalLink, FlaskConical, Gift, KeyRound, LoaderCircle, Plus, Search, Sparkles, Terminal, UserPlus, UserRound, X } from 'lucide-react'
import type { AgentConfig, KywaiAgentInfo, VerifiedSeal } from '@shared/types'
import { AGENT_CATALOG, type CatalogEntry } from '@shared/agentCatalog'
import { DEFAULT_AGENTS } from '@shared/defaults'
import { ACCOUNT_PROVIDERS, type AccountProvider } from '@shared/accounts'
import { RobotAvatar } from '@/lib/RobotAvatar'
import { agentLogo } from '@/lib/agentLogo'
import { agentWays } from '@shared/agentWays'
import { api } from '@/lib/api'
import { autoSetupLocal, canAutoSetup } from '@/lib/localAutoSetup'
import { applyConfig } from '@/store/cowork'
import { cx, errorText } from '../common/util'
import { shake } from '@/lib/shake'
import u from '../common/ui.module.css'
import s from './AddAgent.module.css'
import { t } from '@/lib/i18n'
import { ConfigureAgent } from './ConfigureAgent'
import { toBody } from '../common/toBody'
import { MaxButton, titleDoubleClick, useResizableWin } from '../common/ResizableWin'

/** Los argumentos como los escribe una persona: separados por espacios, sin comillas ni símbolos de consola. */
function splitArgs(text: string): string[] | null {
  const parts = text.trim().split(/\s+/).filter(Boolean)
  return parts.every((p) => /^[\p{L}\p{N}_.:\-\/=,@{}]+$/u.test(p)) ? parts : null
}

/** Orden de los gratis: de lo más fácil (sin cuenta ni tarjeta) a lo que pide más condiciones. */
const FREE_FIRST = ['kilo', 'gemini', 'opencode', 'copilot', 'cline', 'aider', 'mistral-vibe', 'antigravity']
const freeRank = (id: string): number => (FREE_FIRST.includes(id) ? FREE_FIRST.indexOf(id) : FREE_FIRST.length)

/**
 * Los agentes de la primera pantalla: los de siempre y los gratis más fáciles. Todo lo demás está en «Más agentes»
 * (la búsqueda y «Solo gratis» lo enseñan todo). Los que están «en pruebas» nunca salen en la primera pantalla.
 */
const FEATURED = ['kywai', 'claude', 'codex', 'gemini', 'qwen', 'hermes', 'muse', 'nvidia', 'kilo']

/** Con qué cuenta entra cada programa (texto de «Otra cuenta»). */
const ACCOUNT_KIND: Record<AccountProvider, string> = {
  claude: 'Otra suscripción de Claude (Pro o Max).',
  codex: 'Otra cuenta de ChatGPT.',
  gemini: 'Otra clave de API de Google AI Studio (o una cuenta de empresa).'
}

/**
 * Elegir un agente para añadir: del catálogo (los que ya tienes con tu suscripción) o cualquier otro programa de
 * terminal. Al añadirlo se le da su robot y su estación; luego el asistente se encarga de instalarlo y de iniciar sesión.
 */
export function AddAgent({
  existing,
  onClose,
  onAdded,
  freeOnly: startFree = false,
  configure,
  initialQuery = ''
}: {
  existing: AgentConfig[]
  onClose: () => void
  onAdded: (id: string) => void
  /** Abrirlo mostrando solo los que se pueden usar gratis. */
  freeOnly?: boolean
  /** Abrirla directamente en «Configura …» para un agente que ya está en el equipo (cambiar o quitar su cuenta). */
  configure?: string
  /** Abrirlo con esta búsqueda ya escrita (por ejemplo «DeepSeek»). */
  initialQuery?: string
}) {
  const [query, setQuery] = useState(initialQuery)
  // Se estira desde los bordes y esquinas, se maximiza y recuerda su tamaño (ResizableWin.tsx).
  const rz = useResizableWin('anadir-agente')
  const [freeOnly, setFreeOnly] = useState(startFree)
  // Sello «Verificado»: qué agentes contestaron anoche una consulta real. Sin una prueba reciente no hay etiquetas.
  const [seal, setSeal] = useState<VerifiedSeal | null>(null)
  useEffect(() => {
    let alive = true
    void api
      ?.getVerifiedAgents?.()
      .then((v) => alive && setSeal(v))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])
  // El Agente kywai (el modelo propio de kywai) sale donde se puede usar: en kywai Cloud o con la cuenta kywai enlazada
  // (con el modelo encendido), y en la app del equipo también antes de enlazarla, para poder hacerlo desde aquí.
  const [kywai, setKywai] = useState<KywaiAgentInfo | null>(null)
  const kywaiHere = kywai?.available === true || kywai?.needsLink === true
  useEffect(() => {
    let alive = true
    void api
      ?.getKywaiAgent?.()
      .then((info) => alive && setKywai(info ?? null))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [badArgs, setBadArgs] = useState(false)
  const argsRef = useRef<HTMLInputElement>(null)
  // Qué se enseña: el catálogo, el formulario de «Otro programa…» o la lista de «Otra cuenta…».
  const [mode, setMode] = useState<'catalog' | 'custom' | 'account'>('catalog')
  // Recién añadido: la ventana pasa a «Configura …» (conectarlo, su modelo y probarlo) en vez de cerrarse.
  const [configuring, setConfiguring] = useState<string | null>(configure ?? null)
  const custom = mode === 'custom'
  const setCustom = (on: boolean) => setMode(on ? 'custom' : 'catalog')
  const [accountName, setAccountName] = useState('')
  const [form, setForm] = useState({ name: '', command: '', promptVia: 'stdin' as 'stdin' | 'file' | 'arg', args: '', login: '' })

  const have = useMemo(() => new Set(existing.map((a) => a.cli?.presetId ?? a.id)), [existing])
  const list = useMemo(() => {
    const q = query.trim().toLowerCase()
    return AGENT_CATALOG.filter((e) => e.repeatable || !have.has(e.id))
      .filter((e) => !e.needsKywai || kywaiHere)
      .filter((e) => !freeOnly || !!e.free)
      .filter((e) => !q || `${e.name} ${t(e.summary)} ${t(e.account)} ${e.free ? `${t('Gratis')} ${t(e.free)}` : ''} ${e.cli?.command ?? ''}`.toLowerCase().includes(q))
      // Con «Solo gratis», primero los que menos piden (Kilo ni siquiera necesita cuenta).
      .sort((x, y) => (freeOnly ? freeRank(x.id) - freeRank(y.id) : 0))
  }, [have, query, freeOnly, kywaiHere])
  // Las entradas de una misma familia (DeepSeek con Claude Code, Aider o su agente propio) van en UNA tarjeta con un
  // selector de programa; la tarjeta sale donde estaba la primera de ellas.
  const cards = useMemo(() => {
    const out: CatalogEntry[][] = []
    const families = new Map<string, CatalogEntry[]>()
    for (const e of list) {
      const name = e.family?.name
      const group = name ? families.get(name) : undefined
      if (group) group.push(e)
      else {
        const fresh = [e]
        if (name) families.set(name, fresh)
        out.push(fresh)
      }
    }
    return out
  }, [list])
  // Qué programa ha elegido la persona en cada tarjeta de familia (si no, el primero que esté probado).
  const [picked, setPicked] = useState<Record<string, string>>({})
  // «Más agentes»: plegado salvo que se busque o se pida «Solo gratis» (entonces sale todo, sin plegar).
  const [showMore, setShowMore] = useState(false)
  const flat = freeOnly || query.trim() !== ''
  const { featured, more } = useMemo(() => {
    const rank = (g: CatalogEntry[]): number => {
      const i = FEATURED.indexOf(g[0].id)
      return i >= 0 ? i : g.some((x) => x.verified) ? 100 : 200
    }
    // Con «Solo gratis» manda el orden de los más fáciles; si no, primero lo recomendado, luego lo probado y al final lo que está en pruebas.
    const sorted = freeOnly ? cards : [...cards].sort((a, b) => rank(a) - rank(b))
    if (flat) return { featured: sorted, more: [] as CatalogEntry[][] }
    return { featured: sorted.filter((g) => FEATURED.includes(g[0].id)), more: sorted.filter((g) => !FEATURED.includes(g[0].id)) }
  }, [cards, flat, freeOnly])

  async function add(entry: CatalogEntry): Promise<void> {
    const a = api
    if (!a || busy) return
    setBusy(entry.id)
    setError(null)
    try {
      const before = new Set(existing.map((x) => x.id))
      const cfg = await a.addAgent({ presetId: entry.id })
      // La configuración nueva entra ya en la app: «Configura …» no espera al aviso del servidor, que en kywai cloud
      // puede tardar o perderse (p. ej. mientras el espacio se actualiza) y la ventana se quedaba en «Preparando…».
      applyConfig(cfg)
      const created = cfg.agents.find((x) => !before.has(x.id))
      const id = created?.id ?? entry.id
      onAdded(id)
      setConfiguring(id)
      // «Modelo local» en la app de escritorio con kywai cloud: se prepara solo (préstamo, Ollama y el modelo que le va bien).
      if (agentWays(entry.id).onDevice && (await canAutoSetup())) void autoSetupLocal(id)
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(null)
    }
  }

  /** Otra cuenta de Claude, Codex o Gemini: un agente más con su propia sesión (inicia sesión en el paso «Sesiones»). */
  async function addAccount(provider: AccountProvider): Promise<void> {
    const a = api
    if (!a || busy) return
    setBusy(`account:${provider}`)
    setError(null)
    try {
      const before = new Set(existing.map((x) => x.id))
      const cfg = await a.addAgent({ accountOf: provider, ...(accountName.trim() ? { name: accountName.trim() } : {}) })
      applyConfig(cfg)
      const created = cfg.agents.find((x) => !before.has(x.id))
      const id = created?.id ?? provider
      onAdded(id)
      setConfiguring(id)
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(null)
    }
  }

  async function addCustom(e: FormEvent): Promise<void> {
    e.preventDefault()
    const a = api
    if (!a || busy) return
    const args = splitArgs(form.args)
    if (!args) {
      setError(t('Los argumentos solo pueden llevar letras, números y . : - / = , @ (separados por espacios).'))
      setBadArgs(true)
      shake(argsRef.current)
      return
    }
    setBadArgs(false)
    setBusy('custom')
    setError(null)
    try {
      const before = new Set(existing.map((x) => x.id))
      const cfg = await a.addAgent({
        name: form.name.trim() || undefined,
        custom: {
          command: form.command.trim(),
          promptVia: form.promptVia,
          args,
          versionArgs: ['--version'],
          ...(form.login.trim() ? { login: form.login.trim() } : {})
        }
      })
      const created = cfg.agents.find((x) => !before.has(x.id))
      const id = created?.id ?? form.command.trim()
      onAdded(id)
      setConfiguring(id)
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(null)
    }
  }

  /** Una tarjeta del catálogo: un agente o una familia con selector de programa. */
  function renderCard(group: CatalogEntry[]) {
                // Una familia sigue con su nombre aunque ya tengas añadidos algunos de sus programas (antes la que
                // quedaba salía suelta, como «DeepSeek Harness»).
                const family = group[0].family
                const recommended = family ? group.find((x) => x.verified) : undefined
                const e = (family && group.find((x) => x.id === picked[family.name])) || recommended || group[0]
                // Un solo sello: «Probado» (lo comprobó la prueba de anoche o su forma de lanzarlo está comprobada) o «En pruebas».
                const night = seal?.agents[e.id]
                const proven = night === true || (night !== false && (e.verified || e.kind !== 'cli'))
                const logo = agentLogo(e.id)
                const robot = !logo && DEFAULT_AGENTS.find((a) => a.id === e.id)
                const ways = agentWays(e.id)
                return (
                  <li key={family ? `family:${family.name}` : e.id} className={s.card} style={{ ['--agent' as string]: e.color }}>
                    <header className={s.cardHead}>
                      {robot ? (
                        <RobotAvatar agent={robot} size={46} />
                      ) : (
                        <span className={s.logo} aria-hidden="true">
                          {logo ? <img src={logo} alt="" width={32} height={32} loading="lazy" /> : <span className={s.dot} />}
                        </span>
                      )}
                      <span className={s.cardTitle}>
                        <span className={s.itemName}>
                          {family ? family.name : e.name}
                          {e.free && <span className={s.free}>{t('Gratis')}</span>}
                          {proven ? (
                            <span
                              className={s.verified}
                              title={night === true ? t('Anoche completó una consulta real en kywai cloud. El sello se gana cada noche.') : t('Su forma de lanzarlo está comprobada.')}
                            >
                              <BadgeCheck size={11} aria-hidden="true" /> {t('Probado')}
                            </span>
                          ) : (
                            <span
                              className={s.beta}
                              title={night === false ? t('Anoche no completó la prueba automática. Puede que hoy necesite algún ajuste.') : t('Su forma de lanzarlo no se ha comprobado a fondo: puede necesitar ajustes.')}
                            >
                              <FlaskConical size={11} aria-hidden="true" /> {t('En pruebas')}
                            </span>
                          )}
                        </span>
                        {e.kind === 'cli' && <code className={cx(s.cmd, s.cardCmd)}>{e.cli?.command}</code>}
                      </span>
                      {e.cli?.url && (
                        <button type="button" className={cx(u.iconBtn, s.link)} title={t('Más información')} aria-label={t('Más información sobre {name}', { name: e.name })} onClick={() => void api?.openExternal(e.cli!.url!)}>
                          <ExternalLink size={14} />
                        </button>
                      )}
                    </header>
                    {family && (
                      <div
                        className={s.variants}
                        role="radiogroup"
                        aria-label={t('Programa')}
                        title={recommended && group.length > 1 ? t('Los mismos modelos de {name}, con el programa que prefieras. {recommended} es el recomendado.', { name: family.name, recommended: recommended.family!.option }) : undefined}
                      >
                        <span className={s.variantsLabel}>{t('Programa')}</span>
                        {group.map((o) => (
                          <button
                            key={o.id}
                            type="button"
                            role="radio"
                            aria-checked={o.id === e.id}
                            className={cx(s.variant, o.id === e.id && s.variantOn)}
                            onClick={() => setPicked((p) => ({ ...p, [family.name]: o.id }))}
                          >
                            {o.family!.option}
                            {group.length > 1 && o.id === recommended?.id && <span className={s.badge}>{t('Recomendado')}</span>}
                          </button>
                        ))}
                      </div>
                    )}
                    <p className={s.itemWhat}>{t(e.summary)}</p>
                    {e.free && <p className={s.itemFree}>{t(e.free)}</p>}
                    <ul className={s.ways} aria-label={t('Formas de conectarlo')}>
                      {ways.onDevice && (
                        <li className={cx(s.way, s.wayMain)} title={t('El modelo corre en tu PC con Ollama, LM Studio o Colibri.')}>
                          <Cpu size={13} aria-hidden="true" />
                          <span className={s.wayText}>{t('En tu equipo')}</span>
                          <span className={s.badge}>{t('Gratis')}</span>
                        </li>
                      )}
                      {ways.included && (
                        <li
                          className={cx(s.way, s.wayMain)}
                          title={kywai?.cloud === false ? t('El modelo corre en los equipos de kywai: solo enlazas tu cuenta kywai, sin ninguna clave.') : t('El modelo corre en los equipos de kywai: no conectas ninguna cuenta ni clave.')}
                        >
                          <Cloud size={13} aria-hidden="true" />
                          <span className={s.wayText}>{kywai?.cloud === false ? t('Con tu cuenta kywai') : t('Incluido en kywai Cloud')}</span>
                          <span className={s.badge}>{t('Créditos kywai')}</span>
                        </li>
                      )}
                      {ways.none && (
                        <li className={cx(s.way, s.wayMain)} title={t('Funciona con sus modelos gratuitos, sin registrarte.')}>
                          <Sparkles size={13} aria-hidden="true" />
                          <span className={s.wayText}>{t('Sin cuenta')}</span>
                          <span className={s.badge}>{t('Recomendado')}</span>
                        </li>
                      )}
                      {ways.account && (
                        <li
                          className={cx(s.way, !ways.none && s.wayMain)}
                          title={ways.none ? t('Para sus modelos de pago.') : t('Usa la suscripción que ya pagas, como en tu terminal: sin claves ni gastos extra.')}
                        >
                          <UserRound size={13} aria-hidden="true" />
                          <span className={s.wayText}>{t('Tu cuenta de {provider}', { provider: t(ways.account) })}</span>
                          {!ways.none && <span className={s.badge}>{t('Recomendado')}</span>}
                        </li>
                      )}
                      {ways.key && (
                        <li
                          className={cx(s.way, !ways.account && !ways.none && s.wayMain)}
                          title={ways.keyFree ? t('Hay clave gratis, con límites.') : t('Con una clave, tu proveedor te cobra cada uso aparte de tu suscripción.')}
                        >
                          <KeyRound size={13} aria-hidden="true" />
                          <span className={s.wayText}>{t('Clave de API de {provider}', { provider: t(ways.key) })}</span>
                          {ways.account || ways.none ? <span className={cx(s.badge, s.badgeAlt)}>{t('Alternativa')}</span> : null}
                        </li>
                      )}
                    </ul>
                    {e.note && <p className={s.itemNote}>{t(e.note)}</p>}
                    {e.details && (
                      <details className={s.more}>
                        <summary>{t('Más detalles')}</summary>
                        <p className={s.itemNote}>{t(e.details)}</p>
                      </details>
                    )}
                    <footer className={s.cardFoot}>
                      <button type="button" className={cx(u.btn, u.btnSm, u.btnPrimary)} disabled={!!busy} onClick={() => void add(e)}>
                        {busy === e.id ? <LoaderCircle size={13} className={u.spin} aria-hidden="true" /> : <Plus size={13} aria-hidden="true" />}
                        {t('Añadir')}
                      </button>
                    </footer>
                  </li>
                )
  }

  return toBody(
    <div className={s.backdrop} role="dialog" aria-modal="true" aria-labelledby="addagent-title" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={rz.ref} className={s.dialog} style={rz.style}>
        <header className={s.head} onDoubleClick={titleDoubleClick(rz)}>
          <div>
            <h2 id="addagent-title" className={s.title}>
              {configure ? t('Configurar agente') : configuring ? t('Agente añadido') : t('Añadir un agente')}
            </h2>
            {!configuring && <p className={s.subtitle}>
              {t('Conecta los agentes que ya usas con tu suscripción: kywai los lanza con la sesión que tengas iniciada en ellos y les reparte trabajo como a los demás.')}{' '}
              {t('Lo recomendado es tu propia cuenta, como en tu terminal; la clave de API queda como alternativa.')}
            </p>}
          </div>
          <MaxButton rz={rz} />
          <button type="button" className={cx(u.iconBtn, s.close)} aria-label={t('Cerrar')} onClick={onClose}>
            <X size={18} />
          </button>
        </header>

        {configuring ? (
          <ConfigureAgent agentId={configuring} onDone={onClose} existing={!!configure} />
        ) : mode === 'account' ? (
          <div className={s.accountPane}>
            <p className={s.hint}>
              {t('Elige el agente que quieres tener otra vez, con otra cuenta. Tendrá su propio nombre, su robot, su cuota y su inicio de sesión; tu agente de siempre sigue con la suya.')}
            </p>
            <label className={s.accountName}>
              <span>{t('Nombre (opcional)')}</span>
              <input value={accountName} onChange={(e) => setAccountName(e.target.value)} placeholder={t('Por ejemplo, «Claude B» o «Claude trabajo»')} maxLength={40} />
            </label>
            <ul className={s.list}>
              {ACCOUNT_PROVIDERS.map((p) => {
                const def = DEFAULT_AGENTS.find((x) => x.provider === p)
                if (!def) return null
                const count = existing.filter((x) => x.provider === p).length
                return (
                  <li key={p} className={s.item} style={{ ['--agent' as string]: def.color }}>
                    {agentLogo(p) ? (
                      <span className={s.logo} aria-hidden="true">
                        <img src={agentLogo(p)} alt="" width={32} height={32} />
                      </span>
                    ) : (
                      <RobotAvatar agent={def} size={36} />
                    )}
                    <span className={s.itemText}>
                      <span className={s.itemName}>
                        {def.name}
                        {count > 0 && <span className={s.cmd}>{count === 1 ? t('ya tienes 1') : t('ya tienes {n}', { n: count })}</span>}
                      </span>
                      <span className={s.itemAccount}>{t(ACCOUNT_KIND[p])}</span>
                    </span>
                    <span className={s.itemActions}>
                      <button type="button" className={cx(u.btn, u.btnSm, u.btnPrimary)} disabled={!!busy} onClick={() => void addAccount(p)}>
                        {busy === `account:${p}` ? <LoaderCircle size={13} className={u.spin} aria-hidden="true" /> : <UserPlus size={13} aria-hidden="true" />}
                        {t('Añadir otra cuenta')}
                      </button>
                    </span>
                  </li>
                )
              })}
            </ul>
            <p className={s.hint}>
              {t('Solo salen los agentes que pueden guardar la sesión de cada cuenta por separado. Usar varias cuentas propias es decisión tuya: revisa las condiciones de cada servicio.')}
            </p>
            <div className={s.formActions}>
              <button type="button" className={cx(u.btn, u.btnGhost)} onClick={() => setMode('catalog')}>
                {t('Volver al catálogo')}
              </button>
            </div>
          </div>
        ) : !custom ? (
          <>
            <div className={s.searchRow}>
              <label className={s.search}>
                <Search size={15} aria-hidden="true" />
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('Buscar un agente…')} aria-label={t('Buscar un agente')} autoFocus />
              </label>
              <button
                type="button"
                className={cx(s.freeToggle, freeOnly && s.freeToggleOn)}
                aria-pressed={freeOnly}
                title={t('Solo los que se pueden usar sin pagar una suscripción')}
                onClick={() => setFreeOnly((v) => !v)}
              >
                <Gift size={14} aria-hidden="true" /> {t('Solo gratis')}
              </button>
            </div>
            <ul className={s.grid}>
              {featured.map(renderCard)}
              {more.length > 0 && (
                <li className={s.moreRow}>
                  <button type="button" className={s.moreBtn} aria-expanded={showMore} onClick={() => setShowMore((v) => !v)}>
                    <ChevronDown size={15} aria-hidden="true" className={cx(s.moreChevron, showMore && s.moreChevronOpen)} />
                    {showMore ? t('Ocultar los demás agentes') : t('Más agentes ({n})', { n: more.length })}
                  </button>
                </li>
              )}
              {showMore && more.map(renderCard)}
              {list.length === 0 && (
                <li className={s.empty}>
                  {freeOnly && query.trim()
                    ? t('Ningún agente gratis coincide. Quita «Solo gratis» para ver todos.')
                    : freeOnly
                      ? t('Ya tienes en tu equipo todos los agentes gratis del catálogo.')
                      : t('No hay ningún agente que coincida. Prueba con «Otro programa…».')}
                </li>
              )}
            </ul>
            <footer className={s.foot}>
              <p className={s.hint}>{t('¿No está el tuyo? Cualquier programa de terminal que atienda un encargo sirve.')}</p>
              <span className={s.footActions}>
                <button type="button" className={u.btn} onClick={() => setMode('account')} title={t('El mismo agente otra vez, con otra cuenta (Claude, Codex o Gemini)')}>
                  <UserPlus size={14} aria-hidden="true" /> {t('Otra cuenta…')}
                </button>
                <button type="button" className={u.btn} onClick={() => setCustom(true)}>
                  <Terminal size={14} aria-hidden="true" /> {t('Otro programa…')}
                </button>
              </span>
            </footer>
          </>
        ) : (
          <form className={s.form} onSubmit={(e) => void addCustom(e)}>
            <label>
              <span>{t('Nombre')}</span>
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={t('Mi agente')} maxLength={40} />
            </label>
            <label>
              <span>{t('Programa (el comando que escribirías en la terminal)')}</span>
              <input
                value={form.command}
                onChange={(e) => setForm({ ...form, command: e.target.value })}
                placeholder="miagente"
                pattern="[\w.\-]+"
                required
                autoComplete="off"
              />
            </label>
            <label>
              <span>{t('Cómo recibe el encargo')}</span>
              <select value={form.promptVia} onChange={(e) => setForm({ ...form, promptVia: e.target.value as 'stdin' | 'file' | 'arg' })}>
                <option value="stdin">{t('Por la entrada estándar (stdin)')}</option>
                <option value="file">{t('En un archivo (')}{'{promptFile}'} {t('en los argumentos)')}</option>
                <option value="arg">{t('Como argumento (')}{'{prompt}'}{t(': se le pide leer el archivo del encargo)')}</option>
              </select>
            </label>
            <label>
              <span>{t('Argumentos de una consulta no interactiva')}</span>
              <input
                ref={argsRef}
                value={form.args}
                onChange={(e) => {
                  setForm({ ...form, args: e.target.value })
                  if (badArgs) setBadArgs(false)
                }}
                placeholder="run --yes {promptFile}"
                autoComplete="off"
                aria-invalid={badArgs || undefined}
                aria-describedby={badArgs ? 'add-agent-error' : undefined}
              />
            </label>
            <label>
              <span>{t('Para iniciar sesión (opcional)')}</span>
              <input value={form.login} onChange={(e) => setForm({ ...form, login: e.target.value })} placeholder={t('miagente login')} autoComplete="off" />
            </label>
            <p className={s.hint}>
              {t('Se ejecuta en la carpeta del proyecto, con la sesión que ya tengas en él. El texto del encargo nunca va en la línea de órdenes.')}
            </p>
            <div className={s.formActions}>
              <button type="button" className={cx(u.btn, u.btnGhost)} onClick={() => setCustom(false)}>
                {t('Volver al catálogo')}
              </button>
              <button type="submit" className={cx(u.btn, u.btnPrimary)} disabled={!!busy || !form.command.trim()}>
                {busy === 'custom' && <LoaderCircle size={14} className={u.spin} aria-hidden="true" />}
                {t('Añadir')}
              </button>
            </div>
          </form>
        )}

        {error && (
          <p className={s.error} role="alert" id="add-agent-error">
            {error}
          </p>
        )}
      </div>
      {rz.grips}
    </div>
  )
}
