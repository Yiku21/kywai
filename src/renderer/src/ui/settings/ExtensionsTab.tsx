import { useEffect, useState, useSyncExternalStore } from 'react'
import { BadgeCheck, BookOpen, CircleHelp, ShieldCheck, Clapperboard, ExternalLink, Globe, Package, Pencil, Plug, Plus, Puzzle, RefreshCw, Search, Server, Trash2 } from 'lucide-react'
import type { ElevenStatus, ProviderKind } from '@shared/types'
import { MCP_AGENT_KINDS, parseMcpPaste, splitCommandLine, type FoundAgentMcp, type McpAgentKind, type McpCatalogItem, type McpRuntime, type McpServerInfo, type McpServerInput, type ModInfo, type ModSoundEvent, type PluginCatalogItem, type PluginInfo, type SkillCatalogItem, type SkillInfo, type SkillPackStatus } from '@shared/extensions'
import { useCowork } from '@/store/cowork'
import { api } from '@/lib/api'
import { t } from '@/lib/i18n'
import { shake } from '@/lib/shake'
import { cx, errorText } from '../common/util'
import u from '../common/ui.module.css'
import s from './ExtensionsTab.module.css'
import { MODS_CHANGED } from '../left/ModsView'
import { modThemeRef, setModTheme, storedModTheme, MOD_THEME_CHANGED } from '@/lib/modTheme'
import { playAlert } from '@/lib/audio'

function subscribeModTheme(cb: () => void): () => void {
  window.addEventListener(MOD_THEME_CHANGED, cb)
  return () => window.removeEventListener(MOD_THEME_CHANGED, cb)
}

/** Lo que instala el botón de un servidor que no arranca porque falta su programa. */
const RUNTIME_LABEL: Record<McpRuntime, string> = { uv: 'uv', node: 'Node.js', blood: 'Blood Browser', obscura: 'Obscura' }

const KIND_LABEL: Record<string, string> = { claude: 'Claude', codex: 'Codex', gemini: 'Gemini', hermes: 'Hermes', qwen: 'Qwen' }

/** Un formulario para añadir o cambiar un servidor. Las claves guardadas no se ven: vacías, se quedan como estaban. */
interface Draft {
  replaces?: string
  id: string
  title: string
  transport: 'stdio' | 'http'
  line: string
  url: string
  /** Variables (local) o cabeceras (remoto): nombre, valor nuevo y si ya hay uno guardado. */
  secrets: Array<{ name: string; value: string; saved: boolean }>
  /** Qué es cada clave (del catálogo). */
  help?: Record<string, string>
  /** Viene del catálogo con algo entre <> o {} que hay que poner a mano. */
  needsEdit?: boolean
}

function lineOf(command = '', args: string[] = []): string {
  return [command, ...args].map((a) => (/[\s"']/.test(a) || !a ? `"${a.replace(/"/g, '\\"')}"` : a)).join(' ')
}

function draftFrom(x: McpServerInput): Draft {
  const map = x.transport === 'http' ? (x.headers ?? {}) : (x.env ?? {})
  return {
    id: x.id,
    title: x.title ?? '',
    transport: x.transport,
    line: lineOf(x.command, x.args),
    url: x.url ?? '',
    secrets: Object.entries(map).map(([name, value]) => ({ name, value, saved: false }))
  }
}

function draftOf(x: McpServerInfo): Draft {
  return {
    replaces: x.id,
    id: x.id,
    title: x.title,
    transport: x.transport,
    line: lineOf(x.command, x.args),
    url: x.url ?? '',
    secrets: (x.transport === 'http' ? x.headerNames : x.envNames).map((name) => ({ name, value: '', saved: true }))
  }
}

function ago(at: number): string {
  const min = Math.round((Date.now() - at) / 60000)
  if (min < 2) return t('ahora mismo')
  if (min < 60) return t('hace {n} min', { n: min })
  const h = Math.round(min / 60)
  return h < 48 ? t('hace {n} h', { n: h }) : t('hace {n} días', { n: Math.round(h / 24) })
}

type Section = 'mcp' | 'apps' | 'skills' | 'plugins' | 'mods'

/**
 * Ajustes › Extensiones: los servidores MCP que añades tú y a qué agentes llegan (un chip por agente), y las
 * habilidades del equipo. Las dos cosas se pueden instalar desde su catálogo.
 */

export function ExtensionsTab() {
  const [section, setSection] = useState<Section>('mcp')
  return (
    <>
      <header className={s.head}>
        <h3 className={s.title}>{t('Extensiones')}</h3>
        <p className={s.subtitle}>{t('Herramientas y habilidades para los agentes, con su catálogo para instalarlas con un clic.')}</p>
      </header>
      <div className={s.segWrap}>
        <div className={s.seg} role="tablist" aria-label={t('Extensiones')}>
          <button type="button" role="tab" aria-selected={section === 'mcp'} className={cx(s.segBtn, section === 'mcp' && s.segOn)} onClick={() => setSection('mcp')}>
            <Server size={14} aria-hidden="true" />
            {t('Servidores MCP')}
          </button>
          <button type="button" role="tab" aria-selected={section === 'apps'} className={cx(s.segBtn, section === 'apps' && s.segOn)} onClick={() => setSection('apps')}>
            <Plug size={14} aria-hidden="true" />
            {t('Apps conectadas')}
          </button>
          <button type="button" role="tab" aria-selected={section === 'skills'} className={cx(s.segBtn, section === 'skills' && s.segOn)} onClick={() => setSection('skills')}>
            <BookOpen size={14} aria-hidden="true" />
            {t('Habilidades')}
          </button>
          <button type="button" role="tab" aria-selected={section === 'plugins'} className={cx(s.segBtn, section === 'plugins' && s.segOn)} onClick={() => setSection('plugins')}>
            <Package size={14} aria-hidden="true" />
            {t('Plugins')}
          </button>
          <button type="button" role="tab" aria-selected={section === 'mods'} className={cx(s.segBtn, section === 'mods' && s.segOn)} onClick={() => setSection('mods')}>
            <Puzzle size={14} aria-hidden="true" />
            {t('Mods')}
          </button>
        </div>
      </div>
      {section === 'mcp' ? <McpSection /> : section === 'apps' ? <AppsSection /> : section === 'skills' ? <SkillsSection /> : section === 'plugins' ? <PluginsSection /> : <ModsSection />}
    </>
  )
}

/**
 * Los servidores MCP que añades tú y a qué agentes llegan (un chip por agente). Al encender uno para un agente,
 * kywai lo prueba antes; si falla, se queda apagado y dice por qué.
 */
function McpSection() {
  const agents = useCowork((st) => st.config.agents)
  const live = useCowork((st) => st.mode === 'live') && !!api
  const [list, setList] = useState<McpServerInfo[]>([])
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [paste, setPaste] = useState<string | null>(null)
  const [badPaste, setBadPaste] = useState(false)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [catalog, setCatalog] = useState(false)

  useEffect(() => {
    if (!live) return
    api!
      .listMcpServers()
      .then(setList)
      .catch((e) => setError(errorText(e)))
      .finally(() => setLoaded(true))
  }, [live])

  async function run(key: string, fn: () => Promise<McpServerInfo[]>): Promise<boolean> {
    setError(null)
    setBusy(key)
    try {
      setList(await fn())
      return true
    } catch (e) {
      setError(errorText(e))
      return false
    } finally {
      setBusy(null)
    }
  }

  // Los tipos de agente que tiene el equipo (para los chips), con el color del primero de cada tipo.
  const kinds: Array<{ kind: ProviderKind; color: string; name: string }> = []
  for (const a of agents) if (a.enabled && !a.isSubagent && !kinds.some((k) => k.kind === a.provider)) kinds.push({ kind: a.provider, color: a.color, name: a.name })
  for (const k of MCP_AGENT_KINDS) if (!kinds.some((x) => x.kind === k)) kinds.push({ kind: k, color: 'var(--text-3)', name: KIND_LABEL[k] })
  // Primero los que pueden recibirlos (Claude, Codex, Gemini, Hermes), en ese orden; después los demás, en gris.
  const rank = (k: ProviderKind): number => {
    const i = MCP_AGENT_KINDS.indexOf(k as McpAgentKind)
    return i < 0 ? 9 : i
  }
  kinds.sort((a, b) => rank(a.kind) - rank(b.kind))

  /** Abre el formulario con lo entendido (si el nombre ya existe, se sugiere otro). */
  function open(first: McpServerInput, extra: Partial<Draft> = {}): void {
    let id = first.id
    for (let i = 2; list.some((x) => x.id === id); i++) id = `${first.id.slice(0, 28)}-${i}`
    setDraft({ ...draftFrom({ ...first, id }), ...extra })
  }

  function understand(): void {
    const r = parseMcpPaste(paste ?? '')
    if (typeof r === 'string') {
      setError(t(r))
      setBadPaste(true)
      shake(document.getElementById('mcp-paste'))
      return
    }
    setBadPaste(false)
    setError(null)
    setPaste(null)
    open(r[0])
  }

  function fromCatalog(item: McpCatalogItem): void {
    if (!item.install) return
    setCatalog(false)
    setError(null)
    open(item.install, { help: Object.fromEntries(item.keys.map((k) => [k.name, k.description])), needsEdit: item.needsEdit })
  }

  async function save(d: Draft): Promise<void> {
    const words = splitCommandLine(d.line)
    const map = Object.fromEntries(d.secrets.filter((x) => x.name.trim()).map((x) => [x.name.trim(), x.value]))
    const input: McpServerInput = {
      id: d.id.trim().toLowerCase(),
      title: d.title.trim() || undefined,
      transport: d.transport,
      ...(d.transport === 'stdio' ? { command: words[0] ?? '', args: words.slice(1), env: map } : { url: d.url.trim(), headers: map })
    }
    const ok = await run('save', () => api!.saveMcpServer(input, d.replaces))
    if (!ok) return
    setDraft(null)
    // Recién añadido o cambiado: se prueba enseguida para que se vea si funciona.
    await run(`test:${input.id}`, () => api!.testMcpServer(input.id))
  }

  function toggle(x: McpServerInfo, kind: McpAgentKind): void {
    const on = x.agents.includes(kind)
    const next = on ? x.agents.filter((k) => k !== kind) : [...x.agents, kind]
    void run(`agents:${x.id}:${kind}`, () => api!.setMcpServerAgents(x.id, next))
  }

  function remove(x: McpServerInfo): void {
    if (!window.confirm(t('¿Quitar «{name}»? Dejará de llegar a los agentes.', { name: x.title }))) return
    void run(`remove:${x.id}`, () => api!.removeMcpServer(x.id))
  }

  return (
    <>
      <div className={s.bar}>
        <span className={s.muted}>{t('Servidores MCP que das a los agentes. Cada tarea recibe solo los que su agente tiene encendidos.')}</span>
        <span className={s.barBtns}>
          <button type="button" className={cx(u.btn, u.btnSm)} disabled={!live || paste !== null || !!draft} onClick={() => setPaste('')}>
            <Plus size={15} aria-hidden="true" />
            {t('Añadir a mano')}
          </button>
          <button type="button" className={cx(u.btn, u.btnSm, u.btnPrimary)} disabled={!live || !!draft} aria-pressed={catalog} onClick={() => setCatalog(!catalog)}>
            <Search size={15} aria-hidden="true" />
            {catalog ? t('Cerrar catálogo') : t('Explorar catálogo')}
          </button>
        </span>
      </div>

      {catalog && live && <McpCatalog installed={list.map((x) => x.title.toLowerCase())} onInstall={fromCatalog} />}

      {!live && <p className={s.muted}>{t('No disponible en modo demo')}</p>}

      {paste !== null && (
        <div className={s.form}>
          <label className={s.label} htmlFor="mcp-paste">
            {t('Pega la línea de su README, su JSON o su dirección')}
          </label>
          <textarea
            id="mcp-paste"
            className={s.textarea}
            rows={4}
            autoFocus
            spellCheck={false}
            placeholder={'npx -y @playwright/mcp@latest\n{ "mcpServers": { … } }\nhttps://…/mcp'}
            value={paste}
            onChange={(e) => {
              setPaste(e.target.value)
              if (badPaste) setBadPaste(false)
            }}
            aria-invalid={badPaste || undefined}
          />
          <div className={s.actions}>
            <button type="button" className={cx(u.btn, u.btnSm)} onClick={() => setPaste(null)}>
              {t('Cancelar')}
            </button>
            <button type="button" className={cx(u.btn, u.btnSm, u.btnPrimary)} disabled={!paste.trim()} onClick={understand}>
              {t('Continuar')}
            </button>
          </div>
        </div>
      )}

      {draft && <DraftForm draft={draft} onChange={setDraft} onCancel={() => setDraft(null)} onSave={() => void save(draft)} saving={busy === 'save'} />}

      {error && (
        <p className={s.error} role="alert">
          {error}
        </p>
      )}

      {live && loaded && !list.length && paste === null && !draft && (
        <p className={s.muted}>{t('Aún no hay ninguno. Añade uno pegando la línea de instalación de su README (por ejemplo «npx -y @playwright/mcp@latest»).')}</p>
      )}

      <ul className={s.list}>
        {list.map((x) => {
          const testing = busy === `test:${x.id}` || (busy?.startsWith(`agents:${x.id}:`) ?? false)
          const installing = busy === `runtime:${x.id}`
          const runtime = !testing && x.test && !x.test.ok ? x.test.runtime : undefined
          return (
            <li key={x.id} className={s.item}>
              <span className={s.icon} aria-hidden="true">
                {x.transport === 'http' ? <Globe size={18} /> : <Server size={18} />}
              </span>
              <span className={s.text}>
                <span className={s.name}>
                  {x.title}
                  {x.title !== x.id && <small>{x.id}</small>}
                  {x.plugin && <span className={s.tag}>{t('Plugin: {name}', { name: x.plugin })}</span>}
                </span>
                <span className={s.cmd} title={x.transport === 'http' ? x.url : lineOf(x.command, x.args)}>
                  {x.transport === 'http' ? x.url : lineOf(x.command, x.args)}
                </span>
                <span className={cx(s.status, testing ? s.wait : x.test?.ok ? s.ok : x.test ? s.bad : undefined)}>
                  {testing
                    ? t('Probando… (la primera vez puede tardar: descarga el servidor)')
                    : installing
                      ? t('Instalando {name}… (puede tardar unos minutos)', { name: RUNTIME_LABEL[x.test?.runtime ?? 'uv'] })
                      : x.test
                        ? `${x.test.ok ? '●' : '▲'} ${x.test.message} · ${ago(x.test.at)}`
                        : t('Sin probar')}
                </span>
                {runtime && !installing && (
                  <button
                    type="button"
                    className={cx(u.btn, u.btnSm, s.fixBtn)}
                    disabled={!!busy}
                    title={t('Se instala en el equipo donde trabajan los agentes, y después se vuelve a probar el servidor')}
                    onClick={() =>
                      void run(`runtime:${x.id}`, async () => {
                        const r = await api!.installMcpRuntime(x.id)
                        if (!r.ok) setError(r.message)
                        return r.servers
                      })
                    }
                  >
                    {t('Instalar {name}', { name: RUNTIME_LABEL[runtime] })}
                  </button>
                )}
              </span>
              <span className={s.side}>
                <span className={s.chips}>
                  {kinds.map(({ kind, color, name }) => {
                    const can = MCP_AGENT_KINDS.includes(kind as McpAgentKind)
                    const on = can && x.agents.includes(kind as McpAgentKind)
                    const label = can ? (KIND_LABEL[kind] ?? name) : name
                    return (
                      <button
                        key={kind}
                        type="button"
                        className={cx(s.chip, on && s.chipOn, !can && s.chipNo)}
                        style={{ ['--c' as string]: color }}
                        disabled={!can || !!busy}
                        aria-pressed={on}
                        title={can ? (on ? t('Llega a {name}: pulsa para quitárselo', { name: label }) : t('Dárselo a {name} (se prueba antes)', { name: label })) : t('{name} aún no puede recibir servidores MCP de kywai', { name: label })}
                        onClick={() => can && toggle(x, kind as McpAgentKind)}
                      >
                        <span className={s.dot} aria-hidden="true" />
                        {label}
                      </button>
                    )
                  })}
                </span>
                <span className={s.tools}>
                  <button type="button" className={cx(u.iconBtn, u.iconBtnSm)} disabled={!!busy} title={t('Probar')} aria-label={t('Probar')} onClick={() => void run(`test:${x.id}`, () => api!.testMcpServer(x.id))}>
                    <RefreshCw size={15} className={cx(testing && u.spin)} aria-hidden="true" />
                  </button>
                  <button type="button" className={cx(u.iconBtn, u.iconBtnSm)} disabled={!!busy || !!draft} title={t('Cambiar')} aria-label={t('Cambiar')} onClick={() => setDraft(draftOf(x))}>
                    <Pencil size={15} aria-hidden="true" />
                  </button>
                  <button type="button" className={cx(u.iconBtn, u.iconBtnSm)} disabled={!!busy} title={t('Quitar')} aria-label={t('Quitar')} onClick={() => remove(x)}>
                    <Trash2 size={15} aria-hidden="true" />
                  </button>
                </span>
              </span>
            </li>
          )
        })}
      </ul>

      {live && <FoundInAgents list={list} busy={busy} onImport={(id) => void run(`import:${id}`, () => api!.importAgentMcp!(id))} />}

      <p className={s.note}>
        {t('Al dárselo a un agente, kywai lo arranca y comprueba que responde. Si falla, se queda apagado y te dice por qué: ninguna tarea se rompe por una extensión. El coordinador sabe qué herramientas tiene cada agente y reparte el trabajo con eso en cuenta.')}
      </p>
    </>
  )
}

/**
 * «En tus agentes» (idea de Orca): los servidores MCP que ya tienes puestos en Claude Code, Codex o Gemini CLI y aún no
 * están aquí, para traerlos con un botón. Solo se leen sus archivos; sus claves no llegan a la interfaz.
 */
function FoundInAgents({ list, busy, onImport }: { list: McpServerInfo[]; busy: string | null; onImport: (id: string) => void }) {
  const [found, setFound] = useState<FoundAgentMcp[] | null>(null)
  const key = list.map((x) => x.id).join(',')
  useEffect(() => {
    if (!api?.listAgentMcp) return
    let alive = true
    api.listAgentMcp().then(
      (v) => alive && setFound(v),
      () => alive && setFound([])
    )
    return () => {
      alive = false
    }
  }, [key])
  if (!found?.length) return null
  return (
    <>
      <span className={s.section}>{t('En tus agentes')}</span>
      <p className={s.muted}>{t('Ya los tienes puestos en estos agentes por tu cuenta. Tráelos a kywai y llegarán a sus tareas sin volver a escribirlos (sus claves se guardan cifradas).')}</p>
      <ul className={s.list}>
        {found.map((x) => {
          const line = x.transport === 'http' ? (x.url ?? '') : lineOf(x.command, x.args)
          const importing = busy === `import:${x.id}`
          return (
            <li key={x.id} className={s.item}>
              <span className={s.icon} aria-hidden="true">
                {x.transport === 'http' ? <Globe size={18} /> : <Server size={18} />}
              </span>
              <span className={s.text}>
                <span className={s.name}>{x.id}</span>
                <span className={s.cmd} title={line}>
                  {line}
                </span>
                <span className={s.status}>
                  {importing
                    ? t('Trayéndolo y probándolo…')
                    : t('Está en: {agents}', { agents: x.from.map((k) => KIND_LABEL[k] ?? k).join(', ') })}
                  {!importing && x.envNames.length + x.headerNames.length > 0 && ` · ${t('con {n} claves', { n: x.envNames.length + x.headerNames.length })}`}
                </span>
              </span>
              <span className={s.side}>
                <button type="button" className={cx(u.btn, u.btnSm, u.btnPrimary)} disabled={!!busy} onClick={() => onImport(x.id)}>
                  <Plus size={15} aria-hidden="true" />
                  {t('Traer a kywai')}
                </button>
              </span>
            </li>
          )
        })}
      </ul>
    </>
  )
}

function DraftForm({ draft, onChange, onCancel, onSave, saving }: { draft: Draft; onChange: (d: Draft) => void; onCancel: () => void; onSave: () => void; saving: boolean }) {
  const set = (p: Partial<Draft>): void => onChange({ ...draft, ...p })
  const setSecret = (i: number, p: Partial<Draft['secrets'][number]>): void => set({ secrets: draft.secrets.map((x, j) => (j === i ? { ...x, ...p } : x)) })
  const http = draft.transport === 'http'
  return (
    <div className={s.form}>
      {draft.needsEdit && <p className={s.warnNote}>{t('Cambia lo que va entre <> o {} por tu valor antes de guardar.')}</p>}
      <div className={s.grid}>
        <label className={s.label}>
          {t('Nombre')}
          <input className={s.input} value={draft.id} spellCheck={false} maxLength={31} onChange={(e) => set({ id: e.target.value })} />
        </label>
        <label className={s.label}>
          {t('Título (opcional)')}
          <input className={s.input} value={draft.title} maxLength={80} placeholder={draft.id} onChange={(e) => set({ title: e.target.value })} />
        </label>
      </div>
      <label className={s.label}>
        {http ? t('Dirección') : t('Orden que lo arranca')}
        <input
          className={cx(s.input, s.mono)}
          spellCheck={false}
          value={http ? draft.url : draft.line}
          onChange={(e) => (http ? set({ url: e.target.value }) : set({ line: e.target.value }))}
        />
      </label>
      <div className={s.label}>
        {http ? t('Cabeceras (por ejemplo Authorization: Bearer …)') : t('Variables (claves de API, tokens…)')}
        {draft.secrets.map((x, i) => (
          <div key={i} className={s.secretWrap}>
          <div className={s.secret}>
            <input className={cx(s.input, s.mono)} value={x.name} spellCheck={false} placeholder={http ? 'Authorization' : 'API_KEY'} aria-label={t('Nombre')} onChange={(e) => setSecret(i, { name: e.target.value })} />
            <input
              className={cx(s.input, s.mono)}
              type="password"
              autoComplete="off"
              value={x.value}
              placeholder={x.saved ? t('Guardada (vacía = no cambiarla)') : t('Valor')}
              aria-label={t('Valor')}
              onChange={(e) => setSecret(i, { value: e.target.value })}
            />
            <button type="button" className={cx(u.iconBtn, u.iconBtnSm)} title={t('Quitar')} aria-label={t('Quitar')} onClick={() => set({ secrets: draft.secrets.filter((_, j) => j !== i) })}>
              <Trash2 size={14} aria-hidden="true" />
            </button>
          </div>
          {draft.help?.[x.name] && <span className={s.hint}>{t(draft.help[x.name])}</span>}
          </div>
        ))}
        <button type="button" className={cx(u.btn, u.btnSm, u.btnGhost, s.addSecret)} onClick={() => set({ secrets: [...draft.secrets, { name: http ? 'Authorization' : '', value: '', saved: false }] })}>
          <Plus size={14} aria-hidden="true" />
          {http ? t('Añadir cabecera') : t('Añadir variable')}
        </button>
      </div>
      <p className={s.hint}>{t('Las claves se guardan cifradas en este equipo y no vuelven a mostrarse.')}</p>
      <div className={s.actions}>
        <button type="button" className={cx(u.btn, u.btnSm)} onClick={onCancel}>
          {t('Cancelar')}
        </button>
        <button type="button" className={cx(u.btn, u.btnSm, u.btnPrimary)} disabled={saving || !draft.id.trim() || !(http ? draft.url.trim() : draft.line.trim())} onClick={onSave}>
          {saving ? t('Guardando…') : t('Guardar y probar')}
        </button>
      </div>
    </div>
  )
}

/** Catálogo de servidores: los destacados y, al buscar, el registro oficial de MCP. */
function McpCatalog({ installed, onInstall }: { installed: string[]; onInstall: (item: McpCatalogItem) => void }) {
  const [query, setQuery] = useState('')
  const [items, setItems] = useState<McpCatalogItem[]>([])
  const [next, setNext] = useState<string | undefined>()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [searched, setSearched] = useState('')

  async function load(q: string, cursor?: string): Promise<void> {
    setLoading(true)
    setError(null)
    try {
      const r = await api!.mcpCatalog(q, cursor)
      setItems((prev) => (cursor ? [...prev, ...r.items] : r.items))
      setNext(r.next)
      setSearched(q)
    } catch (e) {
      setError(errorText(e))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load('')
  }, [])

  return (
    <div className={s.catalog}>
      <form
        className={s.searchRow}
        onSubmit={(e) => {
          e.preventDefault()
          void load(query)
        }}
      >
        <input className={s.input} value={query} placeholder={t('Buscar en el registro oficial de MCP y en Awesome MCP Servers (notion, postgres, slack…)')} aria-label={t('Buscar')} onChange={(e) => setQuery(e.target.value)} />
        <button type="submit" className={cx(u.btn, u.btnSm)} disabled={loading}>
          {t('Buscar')}
        </button>
      </form>
      <p className={s.hint}>{searched ? t('Resultados del registro oficial de MCP y, detrás, de la lista Awesome MCP Servers. Cualquiera puede publicar en los dos: los marcados con ✓ son de empresas conocidas.') : t('Destacados. Busca para ver los miles del registro oficial de MCP.')}</p>
      {error && (
        <p className={s.error} role="alert">
          {error}
        </p>
      )}
      <ul className={s.list}>
        {items.map((x) => {
          const have = installed.includes(x.title.toLowerCase())
          return (
            <li key={x.name} className={s.item}>
              <span className={s.icon} aria-hidden="true">
                {x.kind === 'http' ? <Globe size={18} /> : <Server size={18} />}
              </span>
              <span className={s.text}>
                <span className={s.name}>
                  {x.title}
                  {x.verified && <BadgeCheck size={14} className={s.verified} aria-label={t('Verificado')} />}
                  <small>{x.name}</small>
                </span>
                {x.description && <span className={s.desc}>{t(x.description)}</span>}
                <span className={s.status}>
                  {x.kind === 'http' ? t('Remoto') : t('En este equipo')}
                  {x.keys.length > 0 && ` · ${t('Pide: {list}', { list: x.keys.map((k) => k.name).join(', ') })}`}
                  {x.unsupported && ` · ${x.unsupported}`}
                </span>
              </span>
              <span className={s.tools}>
                {(x.repo || x.website) && (
                  <button type="button" className={cx(u.iconBtn, u.iconBtnSm)} title={t('Ver su página')} aria-label={t('Ver su página')} onClick={() => void api!.openExternal((x.repo || x.website)!)}>
                    <ExternalLink size={15} aria-hidden="true" />
                  </button>
                )}
                <button type="button" className={cx(u.btn, u.btnSm, !have && u.btnPrimary)} disabled={!x.install} onClick={() => onInstall(x)}>
                  {have ? t('Instalar otra vez') : t('Instalar')}
                </button>
              </span>
            </li>
          )
        })}
      </ul>
      {next && (
        <button type="button" className={cx(u.btn, u.btnSm, s.more)} disabled={loading} onClick={() => void load(searched, next)}>
          {t('Más resultados')}
        </button>
      )}
      {loading && <p className={s.muted}>{t('Buscando…')}</p>}
    </div>
  )
}

/**
 * El paquete «kywai default skills»: las habilidades que kywai trae puestas, agrupadas por tema. Se quita una a una
 * o entero, y lo quitado no vuelve (hasta «Volver a ponerlo»).
 */
function SkillPackCard({ live }: { live: boolean }) {
  const [pack, setPack] = useState<SkillPackStatus | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!live) return
    let stop = false
    const load = (): void => void api!.skillPackStatus().then((p) => !stop && setPack(p), () => undefined)
    load()
    // Mientras se descarga, se va viendo cómo llegan.
    const id = window.setInterval(load, 5000)
    return () => {
      stop = true
      window.clearInterval(id)
    }
  }, [live])

  async function act(fn: () => Promise<SkillPackStatus>): Promise<void> {
    setBusy(true)
    setError(null)
    try {
      setPack(await fn())
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  if (!pack) return null
  const pending = pack.sources.filter((x) => x.pending).length
  return (
    <div className={s.catalog}>
      <span className={s.section}>
        <Package size={15} aria-hidden="true" /> {pack.name}
      </span>
      {pack.off ? (
        <p className={s.hint}>
          {t('Quitaste el paquete: sus habilidades ya no llegan a los agentes.')}{' '}
          <button type="button" className={cx(u.btn, u.btnSm)} disabled={!live || busy} onClick={() => void act(() => api!.restoreSkillPack(false))}>
            {t('Volver a ponerlo')}
          </button>
        </p>
      ) : (
        <>
          <p className={s.hint}>
            {t('Vienen puestas: {n} habilidades de {m} temas. Cada agente recibe entera solo la que encaja con su tarea, así no gasta de más.', { n: pack.total, m: pack.sources.filter((x) => x.skills.length).length })}
            {pending > 0 && ` ${pack.installing ? t('Descargando {n} temas…', { n: pending }) : t('Faltan {n} temas: se descargan solos al arrancar.', { n: pending })}`}
            {pack.removed > 0 && ` ${t('Quitaste {n}: no vuelven.', { n: pack.removed })}`}
          </p>
          <ul className={s.list}>
            {pack.sources
              .filter((x) => x.skills.length)
              .flatMap((src) => [
                <li key={src.source} className={s.item}>
                  <span className={s.icon} aria-hidden="true">
                    <BookOpen size={18} />
                  </span>
                  <span className={s.text}>
                    <span className={s.name}>
                      {src.label} <small>{src.source}</small>
                    </span>
                    <span className={s.desc}>{t(src.what)}</span>
                  </span>
                  <span className={s.tools}>
                    <button type="button" className={cx(u.btn, u.btnSm)} aria-expanded={open === src.source} onClick={() => setOpen(open === src.source ? null : src.source)}>
                      {open === src.source ? t('Ocultar') : t('Ver {n}', { n: src.skills.length })}
                    </button>
                  </span>
                </li>,
                open === src.source && (
                  <li key={`${src.source}:list`} className={s.packList}>
                  <ul className={s.list}>
                    {src.skills.map((k) => (
                      <li key={k.name} className={s.item}>
                        <span className={s.text}>
                          <span className={s.name}>{k.name}</span>
                          {k.description && <span className={s.desc}>{k.description}</span>}
                        </span>
                        <span className={s.tools}>
                          <button
                            type="button"
                            className={cx(u.iconBtn, u.iconBtnSm)}
                            disabled={!live || busy}
                            title={t('Quitar')}
                            aria-label={t('Quitar')}
                            onClick={() => {
                              if (window.confirm(t('¿Quitar «{name}»? Dejará de llegar a los agentes.', { name: k.name }))) void act(() => api!.removePackSkill(src.source, k.name))
                            }}
                          >
                            <Trash2 size={15} aria-hidden="true" />
                          </button>
                        </span>
                      </li>
                    ))}
                  </ul>
                  </li>
                )
              ])}
          </ul>
          <p className={s.hint}>
            <button type="button" className={cx(u.btn, u.btnSm)} disabled={!live || busy || pack.installing} title={t('Vuelve a descargar todas sus fuentes, sin las que quitaste')} onClick={() => void act(() => api!.restoreSkillPack(false))}>
              <RefreshCw size={14} aria-hidden="true" /> {t('Poner al día')}
            </button>{' '}
            <button
              type="button"
              className={cx(u.btn, u.btnSm)}
              disabled={!live || busy}
              onClick={() => {
                if (window.confirm(t('¿Quitar el paquete entero? Sus habilidades dejarán de llegar a los agentes. Lo puedes volver a poner cuando quieras.'))) void act(() => api!.removeSkillPack())
              }}
            >
              <Trash2 size={14} aria-hidden="true" /> {t('Quitar el paquete')}
            </button>
          </p>
        </>
      )}
      {error && (
        <p className={s.error} role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

/** Las habilidades del equipo (carpeta «habilidades»): las instaladas y su catálogo. */
function SkillsSection() {
  const live = useCowork((st) => st.mode === 'live') && !!api
  const [skills, setSkills] = useState<SkillInfo[]>([])
  const [items, setItems] = useState<SkillCatalogItem[]>([])
  const [query, setQuery] = useState('')
  const [link, setLink] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [searched, setSearched] = useState(false)
  const [scanner, setScanner] = useState<{ installed: boolean; version?: string } | null>(null)

  useEffect(() => {
    if (!live) return
    api!.listSkills().then(setSkills, (e) => setError(errorText(e)))
    api!.skillCatalog('').then(setItems, () => undefined)
    api!.skillScanStatus().then(setScanner, () => undefined)
  }, [live])

  async function run(key: string, fn: () => Promise<void>): Promise<void> {
    setBusy(key)
    setError(null)
    setDone(null)
    try {
      await fn()
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(null)
    }
  }

  const installed = (r: { installed: string[]; skills: SkillInfo[]; warnings?: string[] }): void => {
    setSkills(r.skills)
    const video = r.skills.filter((x) => x.video && r.installed.includes(x.name)).map((x) => x.name)
    const what =
      video.length === r.installed.length
        ? t('Instalada en el estudio de vídeo: {list}', { list: r.installed.join(', ') })
        : t('Instalada: {list}', { list: r.installed.join(', ') })
    setDone([what, ...(r.warnings ?? [])].join(' · '))
  }

  return (
    <>
      <p className={s.muted}>{t('Procedimientos escritos (SKILL.md) que leen todos los agentes, sea cual sea su programa. Están en la carpeta «habilidades» de kywai.')}</p>

      <SkillPackCard live={live} />

      {live && skills.length > 0 && <span className={s.section}>{t('Instaladas aparte')}</span>}
      <ul className={s.list}>
        {skills.map((x) => (
          <li key={x.name} className={s.item}>
            <span className={s.icon} aria-hidden="true" title={x.video ? t('De vídeo: está en la carpeta del estudio de vídeo y la usa el guion de los vídeos') : undefined}>
              {x.video ? <Clapperboard size={18} /> : <BookOpen size={18} />}
            </span>
            <span className={s.text}>
              <span className={s.name}>{x.name}</span>
              {x.description && <span className={s.desc}>{x.description}</span>}
              {x.video && <span className={s.status}>{t('En el estudio de vídeo')}</span>}
            </span>
            <span className={s.tools}>
              <button
                type="button"
                className={cx(u.iconBtn, u.iconBtnSm)}
                disabled={!!busy}
                title={t('Quitar')}
                aria-label={t('Quitar')}
                onClick={() => {
                  if (window.confirm(t('¿Quitar «{name}»? Dejará de llegar a los agentes.', { name: x.name }))) void run(`rm:${x.name}`, async () => setSkills(await api!.removeSkill(x.name)))
                }}
              >
                <Trash2 size={15} aria-hidden="true" />
              </button>
            </span>
          </li>
        ))}
      </ul>

      {scanner && (
        <p className={s.hint}>
          <ShieldCheck size={14} aria-hidden="true" />{' '}
          {scanner.installed
            ? t('Revisión de seguridad activa: SkillSpector (NVIDIA) revisa cada habilidad y plugin antes de instalarlo y bloquea los peligrosos.')
            : t('Sin revisión de seguridad: instala SkillSpector (NVIDIA, gratis) para revisar cada habilidad y plugin antes de que llegue a los agentes.')}{' '}
          {!scanner.installed && (
            <button
              type="button"
              className={cx(u.btn, u.btnSm)}
              disabled={!live || !!busy}
              title={t('Se instala con uv en el equipo donde trabajan los agentes (unos minutos)')}
              onClick={() =>
                void run('scanner', async () => {
                  const r = await api!.installSkillScanner()
                  setScanner(r.status)
                  if (r.ok) setDone(r.message)
                  else setError(r.message)
                })
              }
            >
              {busy === 'scanner' ? t('Instalando…') : t('Instalar SkillSpector')}
            </button>
          )}
        </p>
      )}

      <div className={s.catalog}>
        <span className={s.section}>{t('Instalar habilidades')}</span>
        <form
          className={s.searchRow}
          onSubmit={(e) => {
            e.preventDefault()
            void run('search', async () => {
              setItems(await api!.skillCatalog(query))
              setSearched(!!query.trim())
            })
          }}
        >
          <input className={s.input} value={query} disabled={!live} placeholder={t('Buscar en skills.sh (pdf, diseño, pruebas…)')} aria-label={t('Buscar')} onChange={(e) => setQuery(e.target.value)} />
          <button type="submit" className={cx(u.btn, u.btnSm)} disabled={!live || !!busy}>
            {t('Buscar')}
          </button>
        </form>
        <form
          className={s.searchRow}
          onSubmit={(e) => {
            e.preventDefault()
            void run('link', async () => {
              installed(await api!.installSkillLink(link))
              setLink('')
            })
          }}
        >
          <input className={cx(s.input, s.mono)} value={link} disabled={!live} spellCheck={false} placeholder="https://github.com/dueño/repositorio" aria-label={t('Enlace de GitHub')} onChange={(e) => setLink(e.target.value)} />
          <button type="submit" className={cx(u.btn, u.btnSm)} disabled={!live || !!busy || !link.trim()}>
            {busy === 'link' ? t('Instalando…') : t('Instalar desde el enlace')}
          </button>
        </form>
        <p className={s.hint}>{searched ? t('Resultados de skills.sh. Cualquiera puede publicar: los marcados con ✓ son de fuentes conocidas.') : t('Destacadas. Busca para ver las de skills.sh, o pega el enlace de un repositorio de GitHub con skills.')}</p>
        {error && (
          <p className={s.error} role="alert">
            {error}
          </p>
        )}
        {done && <p className={s.okNote}>{done}</p>}
        <ul className={s.list}>
          {items.map((x) => {
            const key = `${x.source}/${x.skillId}`
            const have = skills.some((k) => k.name.toLowerCase() === (x.skillId || x.name).toLowerCase())
            return (
              <li key={key} className={s.item}>
                <span className={s.icon} aria-hidden="true">
                  <BookOpen size={18} />
                </span>
                <span className={s.text}>
                  <span className={s.name}>
                    {t(x.name)}
                    {x.verified && <BadgeCheck size={14} className={s.verified} aria-label={t('Verificado')} />}
                    <small>{x.source}</small>
                  </span>
                  {x.description && <span className={s.desc}>{t(x.description)}</span>}
                  {x.installs > 0 && <span className={s.status}>{t('{n} instalaciones', { n: x.installs.toLocaleString() })}</span>}
                </span>
                <span className={s.tools}>
                  <button type="button" className={cx(u.iconBtn, u.iconBtnSm)} title={t('Ver su página')} aria-label={t('Ver su página')} onClick={() => void api!.openExternal(x.url ?? `https://github.com/${x.source}`)}>
                    <ExternalLink size={15} aria-hidden="true" />
                  </button>
                  <button type="button" className={cx(u.btn, u.btnSm, !have && u.btnPrimary)} disabled={!live || !!busy} onClick={() => void run(key, async () => installed(await api!.installSkill(x.source, x.skillId)))}>
                    {busy === key ? t('Instalando…') : have ? t('Instalar otra vez') : t('Instalar')}
                  </button>
                </span>
              </li>
            )
          })}
        </ul>
      </div>
      <p className={s.note}>{t('Las habilidades son instrucciones que siguen los agentes: instala solo las de fuentes en las que confíes. Los servidores MCP ejecutan programas en este equipo: revisa la orden antes de guardar.')}</p>
    </>
  )
}

/** Plugins con el formato de Claude Code: los instalados (y lo que trajo cada uno) y los de sus catálogos. */
function PluginsSection() {
  const live = useCowork((st) => st.mode === 'live') && !!api
  const [plugins, setPlugins] = useState<PluginInfo[]>([])
  const [items, setItems] = useState<PluginCatalogItem[]>([])
  const [markets, setMarkets] = useState<string[]>([])
  const [failed, setFailed] = useState<string[]>([])
  const [query, setQuery] = useState('')
  const [link, setLink] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [shown, setShown] = useState(30)

  async function search(q: string): Promise<void> {
    const r = await api!.pluginCatalog(q)
    setItems(r.items)
    setMarkets(r.marketplaces)
    setFailed(r.errors)
    setShown(30)
  }

  useEffect(() => {
    if (!live) return
    api!.listPlugins().then(setPlugins, (e) => setError(errorText(e)))
    search('').catch((e) => setError(errorText(e)))
  }, [live])

  async function run(key: string, fn: () => Promise<void>): Promise<void> {
    setBusy(key)
    setError(null)
    setDone(null)
    try {
      await fn()
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(null)
    }
  }

  const parts = (p: PluginInfo): string =>
    [p.skills.length && t('{n} habilidades', { n: p.skills.length }), p.mcp.length && t('{n} servidores MCP (apagados hasta que los enciendas)', { n: p.mcp.length })].filter(Boolean).join(' · ')

  const installedOk = (list: PluginInfo[], name: string): void => {
    setPlugins(list)
    const p = list.find((x) => x.name === name)
    if (p) setDone(t('Instalado {name}: {parts}', { name: p.title, parts: parts(p) || '—' }))
  }

  return (
    <>
      <p className={s.muted}>{t('Paquetes con el formato de los plugins de Claude Code. Sus habilidades, órdenes y subagentes llegan a todos los agentes como habilidades; sus servidores MCP se añaden apagados para que elijas a quién darlos.')}</p>

      {live && plugins.length === 0 && <p className={s.muted}>{t('Aún no hay ninguno instalado.')}</p>}
      <ul className={s.list}>
        {plugins.map((p) => (
          <li key={p.name} className={s.item}>
            <span className={s.icon} aria-hidden="true" title={p.video ? t('De vídeo: sus habilidades están en la carpeta del estudio de vídeo') : undefined}>
              {p.video ? <Clapperboard size={18} /> : <Package size={18} />}
            </span>
            <span className={s.text}>
              <span className={s.name}>
                {p.title}
                {p.version && <small>{p.version}</small>}
              </span>
              {p.description && <span className={s.desc}>{p.description}</span>}
              <span className={s.status}>{parts(p) || t('Nada que kywai pueda usar')}</span>
              {p.skipped.length > 0 && <span className={s.status}>{t('Sin usar: {list}', { list: p.skipped.join('; ') })}</span>}
              {p.warning && <span className={s.status}>▲ {p.warning}</span>}
            </span>
            <span className={s.tools}>
              <button type="button" className={cx(u.iconBtn, u.iconBtnSm)} disabled={!!busy} title={t('Ver su página')} aria-label={t('Ver su página')} onClick={() => void api!.openExternal(`https://github.com/${p.source.repo}${p.source.path ? `/tree/${p.source.ref}/${p.source.path}` : ''}`)}>
                <ExternalLink size={15} aria-hidden="true" />
              </button>
              <button
                type="button"
                className={cx(u.iconBtn, u.iconBtnSm)}
                disabled={!!busy}
                title={t('Quitar')}
                aria-label={t('Quitar')}
                onClick={() => {
                  if (window.confirm(t('¿Quitar «{name}»? Se borran sus habilidades y sus servidores MCP.', { name: p.title }))) void run(`rm:${p.name}`, async () => setPlugins(await api!.removePlugin(p.name)))
                }}
              >
                <Trash2 size={15} aria-hidden="true" />
              </button>
            </span>
          </li>
        ))}
      </ul>

      <div className={s.catalog}>
        <span className={s.section}>{t('Instalar plugins')}</span>
        <form
          className={s.searchRow}
          onSubmit={(e) => {
            e.preventDefault()
            void run('search', () => search(query))
          }}
        >
          <input className={s.input} value={query} disabled={!live} placeholder={t('Buscar plugins (github, figma, seguridad, ventas…)')} aria-label={t('Buscar')} onChange={(e) => setQuery(e.target.value)} />
          <button type="submit" className={cx(u.btn, u.btnSm)} disabled={!live || !!busy}>
            {t('Buscar')}
          </button>
        </form>
        <form
          className={s.searchRow}
          onSubmit={(e) => {
            e.preventDefault()
            void run('link', async () => {
              const r = await api!.addPluginLink(link)
              setLink('')
              if (r.kind === 'marketplace') {
                await search(query)
                setDone(t('Catálogo añadido: {name}. Sus plugins ya salen en la lista.', { name: r.name }))
              } else installedOk(r.plugins, r.name)
            })
          }}
        >
          <input className={cx(s.input, s.mono)} value={link} disabled={!live} spellCheck={false} placeholder="https://github.com/dueño/repositorio" aria-label={t('Enlace de GitHub')} onChange={(e) => setLink(e.target.value)} />
          <button type="submit" className={cx(u.btn, u.btnSm)} disabled={!live || !!busy || !link.trim()}>
            {busy === 'link' ? t('Instalando…') : t('Añadir el enlace')}
          </button>
        </form>
        <p className={s.hint}>{t('Del catálogo oficial de plugins de Anthropic y del de plugins de trabajo. Pega el enlace de un plugin para instalarlo, o el de otro catálogo (marketplace) para añadirlo.')} {t('{n} plugins', { n: items.length })}</p>
        {markets.length > 2 && <p className={s.hint}>{t('Catálogos: {list}', { list: markets.join(', ') })}</p>}
        {failed.length > 0 && <p className={s.warnNote}>{t('No se pudo leer: {list}', { list: failed.join('; ') })}</p>}
        {error && (
          <p className={s.error} role="alert">
            {error}
          </p>
        )}
        {done && <p className={s.okNote}>{done}</p>}
        <ul className={s.list}>
          {items.slice(0, shown).map((x) => {
            const key = `${x.marketplace}/${x.name}`
            const have = plugins.some((p) => p.name === x.name.toLowerCase())
            return (
              <li key={key} className={s.item}>
                <span className={s.icon} aria-hidden="true">
                  <Package size={18} />
                </span>
                <span className={s.text}>
                  <span className={s.name}>
                    {x.title}
                    {x.verified && <BadgeCheck size={14} className={s.verified} aria-label={t('Verificado')} />}
                    <small>{x.author ?? x.marketplace}</small>
                  </span>
                  {x.description && (
                    <span className={cx(s.desc, s.clamp)} title={x.description}>
                      {x.description}
                    </span>
                  )}
                  {x.category && <span className={s.status}>{x.category}</span>}
                </span>
                <span className={s.tools}>
                  {(x.homepage || x.source) && (
                    <button type="button" className={cx(u.iconBtn, u.iconBtnSm)} title={t('Ver su página')} aria-label={t('Ver su página')} onClick={() => void api!.openExternal(x.homepage ?? `https://github.com/${x.source!.repo}`)}>
                      <ExternalLink size={15} aria-hidden="true" />
                    </button>
                  )}
                  <button
                    type="button"
                    className={cx(u.btn, u.btnSm, !have && u.btnPrimary)}
                    disabled={!live || !!busy || !x.source}
                    title={x.source ? undefined : t('No está en GitHub: kywai aún no sabe descargarlo')}
                    onClick={() => void run(key, async () => installedOk(await api!.installPlugin(x.marketplace, x.name), x.name.toLowerCase()))}
                  >
                    {busy === key ? t('Instalando…') : have ? t('Instalar otra vez') : t('Instalar')}
                  </button>
                </span>
              </li>
            )
          })}
        </ul>
        {items.length > shown && (
          <button type="button" className={cx(u.btn, u.btnSm, s.more)} onClick={() => setShown((n) => n + 30)}>
            {t('Más resultados')}
          </button>
        )}
      </div>
      <p className={s.note}>{t('Los hooks y los servidores de lenguaje de un plugin no se instalan (los cambios de comportamiento llegarán con los mods). Los servidores MCP que solo admiten iniciar sesión en el navegador tampoco: aún no se pueden usar en las tareas.')}</p>
    </>
  )
}

const HOOK_LABEL: Record<string, string> = {
  'request.started': 'Al empezar una petición',
  'request.finished': 'Al acabar una petición',
  'task.started': 'Al empezar una tarea',
  'task.done': 'Al acabar bien una tarea',
  'task.failed': 'Al fallar una tarea'
}

const SOUND_LABEL: Record<ModSoundEvent, string> = {
  message: 'Llega un mensaje',
  taskStart: 'Empieza una tarea',
  taskComplete: 'Acaba una tarea',
  error: 'Algo falla',
  needsYou: 'Te necesita',
  friendMessage: 'Mensaje de un amigo',
  fileCreated: 'Se crea un archivo',
  projectCreated: 'Llega un plan con tareas',
  transfer: 'Una tarea pasa a otro agente',
  callRing: 'Llamada entrante'
}

/** Mods: cambian kywai en sí (órdenes «/…», hooks y paneles junto al chat). */
/**
 * La tarjeta de ElevenLabs dentro de Ajustes › Sonido y voz (antes tenía sección propia, «Multimedia»; el equipo 17 dic 2026
 * la pasó a Sonido y voz). Las voces de pago que kywai usa al leer en voz alta.
 */
export function ElevenVoiceCard() {
  const live = useCowork((st) => st.mode === 'live') && !!api
  return <ElevenPanel live={live} />
}

/** Un paso de una guía «¿Cómo lo hago?»: el texto y, si hace falta, la web que hay que abrir. */
interface GuideStep {
  text: string
  link?: { label: string; url: string }
}

/**
 * El título de una sección con su botón «¿Cómo lo hago?», que despliega debajo los pasos numerados para conseguir lo
 * que piden los cuadros (tokens, claves…), con botones que abren las webs. No envía nada: solo explica.
 */
function SectionWithGuide({ title, steps, note }: { title: string; steps: GuideStep[]; note?: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <div className={s.sectionRow}>
        <span className={s.section}>{title}</span>
        <button type="button" className={cx(u.btn, u.btnSm, s.howBtn)} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          <CircleHelp size={14} aria-hidden="true" />
          {open ? t('Ocultar la guía') : t('¿Cómo lo hago?')}
        </button>
      </div>
      {open && (
        <div className={s.howTo} role="region" aria-label={t('Guía: {title}', { title })}>
          <ol className={s.howSteps}>
            {steps.map((step, i) => (
              <li key={i}>
                {step.text}
                {step.link && (
                  <button type="button" className={s.howLink} onClick={() => window.open(step.link!.url, '_blank', 'noopener')}>
                    {step.link.label}
                    <ExternalLink size={12} aria-hidden="true" />
                  </button>
                )}
              </li>
            ))}
          </ol>
          {note && <p className={s.howNote}>{note}</p>}
        </div>
      )}
    </>
  )
}

/**
 * ElevenLabs v3: la voz de pago que más actúa (emociones, susurros y risas). Con la clave, sus voces salen en «Leer en
 * voz alta» para compararlas de oído con las gratis. La clave se guarda cifrada en este equipo.
 */
function ElevenPanel({ live }: { live: boolean }) {
  const [st, setSt] = useState<ElevenStatus | null>(null)
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!live) return
    api!.elevenStatus().then(setSt, (e) => setError(errorText(e)))
  }, [live])

  const run = (fn: () => Promise<ElevenStatus>): void => {
    setBusy(true)
    setError(null)
    fn()
      .then((r) => {
        setSt(r)
        setKey('')
      }, (e) => setError(errorText(e)))
      .finally(() => setBusy(false))
  }

  return (
    <section className={s.block}>
      <SectionWithGuide
        title={t('Voz de ElevenLabs (de pago)')}
        steps={[
          { text: t('Crea una cuenta en elevenlabs.io (el plan gratis trae 10.000 caracteres al mes; leer una respuesta larga gasta unos 1.000).'), link: { label: t('Abrir ElevenLabs'), url: 'https://elevenlabs.io/app/settings/api-keys' } },
          { text: t('En tu perfil → API Keys, pulsa «Create API Key», dale permiso de «Text to Speech» y de leer «Voices», y copia la clave (empieza por sk_).') },
          { text: t('Pégala aquí abajo y pulsa «Conectar». Si quieres más voces, añádelas a tu cuenta desde la biblioteca de voces de ElevenLabs: salen solas en la lista de voces.') }
        ]}
        note={t('No compartas la clave con nadie (tampoco en un chat): kywai la guarda cifrada en este equipo.')}
      />
      <p className={s.muted}>
        {t('Las voces de ElevenLabs (modelo v3) actúan cada frase: alegres, tristes, susurrando o riéndose. Con la clave, salen en «Leer en voz alta» junto a las gratis para que compares.')}
      </p>
      {st?.connected ? (
        <ul className={s.list}>
          <li className={s.item}>
            <span className={s.icon} aria-hidden="true">
              <BadgeCheck size={18} />
            </span>
            <span className={s.text}>
              <span className={s.name}>{t('Conectada')}</span>
              <span className={s.desc}>{st.error ? st.error : typeof st.left === 'number' ? t('Te quedan {n} caracteres este mes', { n: st.left.toLocaleString() }) : t('Sus voces ya salen en «Leer en voz alta»')}</span>
            </span>
          </li>
        </ul>
      ) : (
        st && (
          <div className={s.searchRow}>
            <input className={s.input} type="password" autoComplete="off" spellCheck={false} placeholder={t('Clave de API (sk_…)')} aria-label={t('Clave de API de ElevenLabs')} value={key} onChange={(e) => setKey(e.target.value)} />
          </div>
        )
      )}
      {live && st && (
        <div className={s.searchRow}>
          {st.connected ? (
            <button type="button" className={cx(u.btn, u.btnSm)} disabled={busy} onClick={() => run(() => api!.disconnectEleven())}>
              {t('Desconectar')}
            </button>
          ) : (
            <button type="button" className={cx(u.btn, u.btnSm, u.btnPrimary)} disabled={busy || !key.trim()} onClick={() => run(() => api!.connectEleven(key.trim()))}>
              {busy ? t('Comprobando…') : t('Conectar')}
            </button>
          )}
        </div>
      )}
      {error && (
        <p className={s.error} role="alert">
          {error}
        </p>
      )}
    </section>
  )
}

function ModsSection() {
  const live = useCowork((st) => st.mode === 'live') && !!api
  const modTheme = useSyncExternalStore(subscribeModTheme, storedModTheme, () => null)
  const [mods, setMods] = useState<ModInfo[]>([])
  const [link, setLink] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)

  useEffect(() => {
    if (live) api!.listMods().then(setMods, (e) => setError(errorText(e)))
  }, [live])

  async function run(key: string, fn: () => Promise<ModInfo[]>, ok?: (list: ModInfo[]) => string): Promise<void> {
    setBusy(key)
    setError(null)
    setDone(null)
    try {
      const list = await fn()
      setMods(list)
      if (ok) setDone(ok(list))
      window.dispatchEvent(new Event(MODS_CHANGED))
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(null)
    }
  }

  const isFolder = (v: string): boolean => /^(\/|~|[A-Za-z]:[\\/])/.test(v.trim())

  return (
    <>
      <p className={s.muted}>{t('Cambian kywai en sí: órdenes «/algo» para el chat, hooks que hacen algo al empezar o acabar una petición o una tarea, paneles que se abren junto al chat (pestaña «Mods») y temas de colores. Cada mod es una carpeta con su kywai-mod.json.')}</p>

      <form
        className={s.searchRow}
        onSubmit={(e) => {
          e.preventDefault()
          const v = link.trim()
          void run('add', () => (isFolder(v) ? api!.installModFolder(v) : api!.installModLink(v)), (list) => {
            setLink('')
            const last = list[list.length - 1]
            return t('Instalado: {name}', { name: last?.title ?? v })
          })
        }}
      >
        <input className={cx(s.input, s.mono)} value={link} disabled={!live} spellCheck={false} placeholder={t('https://github.com/dueño/repo/tree/main/mi-mod o una carpeta de este equipo')} aria-label={t('Enlace de GitHub o carpeta')} onChange={(e) => setLink(e.target.value)} />
        <button type="submit" className={cx(u.btn, u.btnSm, u.btnPrimary)} disabled={!live || !!busy || !link.trim()}>
          {busy === 'add' ? t('Instalando…') : t('Instalar mod')}
        </button>
      </form>
      <p className={s.hint}>
        {t('Prueba con el de ejemplo:')}{' '}
        <button type="button" className={s.linkBtn} onClick={() => setLink('https://github.com/Yiku21/kywai/tree/master/docs/mods/notas-rapidas')}>
          notas-rapidas
        </button>
        {' · '}
        {t('Cómo se hace uno: MANUAL, «Extensiones: mods».')}
      </p>
      {error && (
        <p className={s.error} role="alert">
          {error}
        </p>
      )}
      {done && <p className={s.okNote}>{done}</p>}

      {live && mods.length === 0 && <p className={s.muted}>{t('Aún no hay ninguno instalado.')}</p>}
      <ul className={s.list}>
        {mods.map((m) => (
          <li key={m.name} className={cx(s.item, s.modItem, !m.enabled && s.off)}>
            <span className={s.icon} aria-hidden="true">
              <Puzzle size={18} />
            </span>
            <span className={s.text}>
              <span className={s.name}>
                {m.title}
                {m.version && <small>{m.version}</small>}
                {!m.enabled && <span className={s.tag}>{t('Apagado')}</span>}
              </span>
              {m.description && <span className={s.desc}>{m.description}</span>}
              {m.commands.length > 0 && (
                <span className={s.modBlock}>
                  <span className={s.modLabel}>{t('Órdenes')}</span>
                  {m.commands.map((c) => (
                    <span key={c.name} className={s.modRow}>
                      <code>/{c.name}</code> {c.description}
                      {m.shadowed.includes(c.name) && <span className={s.warnInline}> {t('(no se usa: ese nombre ya lo tiene otro mod o kywai)')}</span>}
                    </span>
                  ))}
                </span>
              )}
              {m.panels.length > 0 && (
                <span className={s.modBlock}>
                  <span className={s.modLabel}>{t('Paneles (pestaña «Mods» junto al chat)')}</span>
                  <span className={s.modRow}>{m.panels.map((p) => p.title).join(', ')}</span>
                </span>
              )}
              {m.themes?.length > 0 && (
                <span className={s.modBlock}>
                  <span className={s.modLabel}>{t('Temas de colores (valen solo en este dispositivo)')}</span>
                  {m.themes.map((th) => {
                    const ref = modThemeRef(m.name, th.id)
                    const on = m.enabled && modTheme === ref
                    return (
                      <span key={th.id} className={s.modRow}>
                        <span className={s.modSwatch} aria-hidden="true" style={{ background: th.colors['bg-panel'] ?? th.colors['bg-app'] ?? 'transparent', borderColor: th.colors.cyan ?? th.colors['text-2'] ?? 'currentColor' }} />
                        {th.title}
                        <button type="button" className={cx(u.btn, u.btnSm, !on && u.btnPrimary)} disabled={!m.enabled} onClick={() => setModTheme(on ? null : ref)}>
                          {on ? t('Quitar') : t('Usar')}
                        </button>
                      </span>
                    )
                  })}
                </span>
              )}
              {m.sounds?.length > 0 && (
                <span className={s.modBlock}>
                  <span className={s.modLabel}>{t('Sonidos de kywai que cambia')}</span>
                  {m.sounds.map((so) => (
                    <span key={so.on} className={s.modRow}>
                      {t(SOUND_LABEL[so.on])}: {so.say ? `«${so.say}»` : <code>{so.file}</code>}
                      <button type="button" className={cx(u.btn, u.btnSm)} disabled={!m.enabled} onClick={() => playAlert(so.on)}>
                        {t('Probar')}
                      </button>
                    </span>
                  ))}
                </span>
              )}
              {m.style && (
                <span className={s.modBlock}>
                  <span className={s.modLabel}>{t('Cambia cómo se ve kywai (hoja de estilo)')}</span>
                  <span className={s.modRow}><code>{m.style}</code></span>
                </span>
              )}
              {m.script && (
                <span className={s.modBlock}>
                  <span className={s.modLabel}>{m.scriptAllowed ? t('Código propio dentro de kywai (con tu permiso)') : t('Código propio dentro de kywai (no corre hasta que des permiso)')}</span>
                  <span className={s.modRow}><code>{m.script}</code></span>
                  {!m.scriptAllowed && <span className={cx(s.modRow, s.warnInline)}>{t('Podrá hacer cualquier cosa en kywai: leer tus chats y archivos y usar tus agentes. Dale permiso solo si te fías de quien lo hizo.')}</span>}
                </span>
              )}
              {m.hooks.length > 0 && (
                <span className={s.modBlock}>
                  <span className={s.modLabel}>{m.hooksAllowed ? t('Hooks (con tu permiso)') : t('Hooks (no se ejecutan hasta que des permiso)')}</span>
                  {m.hooks.map((h, i) => (
                    <span key={i} className={s.modRow}>
                      {t(HOOK_LABEL[h.on] ?? h.on)}: <code>{h.run}</code>
                    </span>
                  ))}
                  {m.lastHook && (
                    <span className={cx(s.modRow, m.lastHook.ok ? s.okText : s.badText)} title={m.lastHook.output}>
                      {m.lastHook.ok ? t('Última vez bien ({when})', { when: ago(m.lastHook.at) }) : t('Última vez falló ({when})', { when: ago(m.lastHook.at) })}
                      {m.lastHook.output && `: ${m.lastHook.output.split('\n').slice(-1)[0].slice(0, 120)}`}
                    </span>
                  )}
                </span>
              )}
              {m.permissions.length > 0 && (
                <span className={s.status}>
                  {t('Permisos: {list}', {
                    list: m.permissions.map((p) => (p === 'network' ? t('sus paneles pueden conectarse a internet') : p === 'chat' ? t('sus paneles pueden proponer mensajes al chat (tú confirmas)') : p)).join('; ')
                  })}
                </span>
              )}
              <span className={s.modActions}>
                <button type="button" className={cx(u.btn, u.btnSm)} disabled={!!busy} onClick={() => void run(`en:${m.name}`, () => api!.setModEnabled(m.name, !m.enabled))}>
                  {m.enabled ? t('Apagar') : t('Encender')}
                </button>
                {m.script && (
                  <button
                    type="button"
                    className={cx(u.btn, u.btnSm, !m.scriptAllowed && u.btnPrimary)}
                    disabled={!!busy}
                    onClick={() => {
                      if (m.scriptAllowed) void run(`sc:${m.name}`, () => api!.allowModScript(m.name, false))
                      else if (window.confirm(t('El código de «{name}» correrá dentro de kywai y podrá hacer cualquier cosa en la app. Empieza así:\n\n{code}\n\n¿Das permiso?', { name: m.title, code: (m.scriptPreview ?? '').slice(0, 600) })))
                        void run(`sc:${m.name}`, () => api!.allowModScript(m.name, true))
                    }}
                  >
                    {m.scriptAllowed ? t('Quitar permiso al código') : t('Permitir su código')}
                  </button>
                )}
                {m.hooks.length > 0 && (
                  <button
                    type="button"
                    className={cx(u.btn, u.btnSm, !m.hooksAllowed && u.btnPrimary)}
                    disabled={!!busy}
                    onClick={() => {
                      if (m.hooksAllowed) void run(`hk:${m.name}`, () => api!.allowModHooks(m.name, false))
                      else if (window.confirm(t('Los hooks de «{name}» ejecutarán estas órdenes en este equipo, en la carpeta del proyecto:\n\n{list}\n\n¿Das permiso?', { name: m.title, list: m.hooks.map((h) => `• ${h.run}`).join('\n') })))
                        void run(`hk:${m.name}`, () => api!.allowModHooks(m.name, true))
                    }}
                  >
                    {m.hooksAllowed ? t('Quitar permiso a los hooks') : t('Permitir sus hooks')}
                  </button>
                )}
                {m.source.startsWith('https://') && (
                  <button type="button" className={cx(u.iconBtn, u.iconBtnSm)} title={t('Ver su página')} aria-label={t('Ver su página')} onClick={() => void api!.openExternal(m.source)}>
                    <ExternalLink size={15} aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  className={cx(u.iconBtn, u.iconBtnSm)}
                  disabled={!!busy}
                  title={t('Quitar')}
                  aria-label={t('Quitar')}
                  onClick={() => {
                    if (window.confirm(t('¿Quitar «{name}»?', { name: m.title }))) void run(`rm:${m.name}`, () => api!.removeMod(m.name))
                  }}
                >
                  <Trash2 size={15} aria-hidden="true" />
                </button>
              </span>
            </span>
          </li>
        ))}
      </ul>
      <p className={s.note}>{t('Los hooks ejecutan órdenes en este equipo: solo das permiso viendo cuáles son, y si una actualización del mod las cambia, hay que volver a darlo. Los paneles no pueden tocar el resto de kywai.')}</p>
    </>
  )
}

/** «Apps conectadas» se mudó a su propia pestaña, Ajustes → Conectores (1.18.0): aquí queda el acceso. */
function AppsSection() {
  return (
    <section className={s.block}>
      <p className={s.muted}>{t('Las apps conectadas (Gmail, Google Drive, GitHub, Notion y más de mil) tienen ahora su propia pestaña: Conectores. Allí ves cuáles están conectadas y las conectas o desconectas con un clic.')}</p>
      <div className={s.searchRow}>
        <button type="button" className={cx(u.btn, u.btnSm, u.btnPrimary)} onClick={() => useCowork.setState({ settingsTab: 'connectors' })}>
          <Plug size={14} aria-hidden="true" /> {t('Abrir Conectores')}
        </button>
      </div>
    </section>
  )
}
