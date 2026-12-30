import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { BadgeCheck, Blocks, BarChart3, Bot, Briefcase, ChevronLeft, ChevronRight, Code2, FileText, Globe, Image as ImageIcon, LayoutGrid, ListChecks, Megaphone, PenTool, Scale, ShieldCheck, Wallet, Check, Download, ExternalLink, Link2, Package, Puzzle, Search, Settings2, Sparkles, Star, Store, Upload, X } from 'lucide-react'
import type { ModInfo } from '@shared/extensions'
import { api } from '@/lib/api'
import { t } from '@/lib/i18n'
import { useEscapeClose } from '../common/hooks'
import { cx } from '../common/util'
import { openSettings } from '../settings/openSettings'
import u from '../common/ui.module.css'
import r from '../header/RemoteAccess.module.css'
import g from '../usage/GalleryDialog.module.css'
import s from './StoreDialog.module.css'
import { toBody } from '../common/toBody'
import { MaxButton, titleDoubleClick, useResizableWin } from '../common/ResizableWin'
import { categoriesOf, categoryCounts, compactCount, featured, type StoreCategory, fromMcp, fromPlugin, fromSkill, sortStore, uniqueItems, type StoreItem, type StoreKind, type StoreSort } from './storeItems'
import { SeDibuja } from '../common/SeDibuja'

type Tab = 'all' | StoreKind | 'mods'

type Origin = 'all' | 'official' | 'community'

const CATEGORY: Record<StoreCategory, () => string> = {
  ai: () => t('IA y agentes'),
  programming: () => t('Programación'),
  design: () => t('Diseño'),
  media: () => t('Imagen y vídeo'),
  marketing: () => t('Marketing'),
  sales: () => t('Ventas'),
  data: () => t('Datos'),
  docs: () => t('Documentos'),
  web: () => t('Web y navegador'),
  security: () => t('Seguridad'),
  productivity: () => t('Productividad'),
  finance: () => t('Finanzas'),
  legal: () => t('Legal')
}
/** Icono y color de cada categoría (tarjetas de la fila de categorías). */
const CATEGORY_LOOK: Record<StoreCategory, { icon: typeof Sparkles; color: string }> = {
  ai: { icon: Bot, color: '#b46cff' },
  programming: { icon: Code2, color: '#207efe' },
  design: { icon: PenTool, color: '#ff6fae' },
  media: { icon: ImageIcon, color: '#ff8a3d' },
  marketing: { icon: Megaphone, color: '#f2b705' },
  sales: { icon: Briefcase, color: '#1fa971' },
  data: { icon: BarChart3, color: '#22b8cf' },
  docs: { icon: FileText, color: '#8fa3bf' },
  web: { icon: Globe, color: '#4dabf7' },
  security: { icon: ShieldCheck, color: '#e5484d' },
  productivity: { icon: ListChecks, color: '#5fd068' },
  finance: { icon: Wallet, color: '#2fbf9b' },
  legal: { icon: Scale, color: '#c49a6c' }
}
/** Cuántas tarjetas se ven de entrada (con cientos, el resto con «Ver más»). */
const PAGE = 60

const KIND: Record<StoreKind, { icon: typeof Sparkles; label: () => string }> = {
  skill: { icon: Sparkles, label: () => t('Habilidad') },
  mcp: { icon: Blocks, label: () => t('Extensión MCP') },
  plugin: { icon: Puzzle, label: () => t('Plugin') }
}

/**
 * La tienda de kywai (idea de Orca y OpenCognit, 7 dic 2026): habilidades, extensiones MCP, plugins y mods en un solo
 * sitio, con destacados, estrellas de GitHub, oficiales o de la comunidad y un botón «Instalar».
 */
export function StoreDialog({ onClose }: { onClose: () => void }) {
  const rz = useResizableWin('tienda')
  useEscapeClose(onClose)
  const [base, setBase] = useState<StoreItem[]>([])
  const [found, setFound] = useState<StoreItem[] | null>(null)
  const [info, setInfo] = useState<Record<string, { stars: number; pushedAt?: number; topics?: string[] }>>({})
  const [category, setCategory] = useState<StoreCategory | null>(null)
  const [limit, setLimit] = useState(PAGE)
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [tab, setTab] = useState<Tab>('all')
  const [origin, setOrigin] = useState<Origin>('all')
  const [sort, setSort] = useState<StoreSort>('featured')
  const [installed, setInstalled] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [mods, setMods] = useState<ModInfo[]>([])
  const [modLink, setModLink] = useState('')

  // Portada: lo destacado de cada catálogo y lo que ya tienes puesto.
  useEffect(() => {
    if (!api) {
      setLoading(false)
      return
    }
    let alive = true
    const a = api
    void Promise.allSettled([a.skillCatalog(''), a.mcpCatalog(''), a.pluginCatalog('')]).then(([sk, mc, pl]) => {
      if (!alive) return
      setBase(
        uniqueItems([
          ...(sk.status === 'fulfilled' ? sk.value.map(fromSkill) : []),
          ...(mc.status === 'fulfilled' ? mc.value.items.map(fromMcp) : []),
          ...(pl.status === 'fulfilled' ? pl.value.items.map(fromPlugin) : [])
        ])
      )
      setLoading(false)
    })
    void Promise.allSettled([a.listSkills(), a.listMcpServers(), a.listPlugins(), a.listMods()]).then(([sk, mc, pl, md]) => {
      if (!alive) return
      const names = new Set<string>()
      if (sk.status === 'fulfilled') for (const x of sk.value) names.add(`skill:${x.name.toLowerCase()}`)
      if (mc.status === 'fulfilled') for (const x of mc.value) names.add(`mcp:${x.id.toLowerCase()}`)
      if (pl.status === 'fulfilled') for (const x of pl.value) names.add(`plugin:${x.name.toLowerCase()}`)
      setInstalled(names)
      if (md.status === 'fulfilled') setMods(md.value)
    })
    return () => {
      alive = false
    }
  }, [])

  // Buscar en los tres catálogos (desde 2 letras, con una pausa para no pedir a cada tecla).
  useEffect(() => {
    const q = query.trim()
    if (!api || q.length < 2) {
      setFound(null)
      return
    }
    const a = api
    let alive = true
    const timer = setTimeout(() => {
      void Promise.allSettled([a.skillCatalog(q), a.mcpCatalog(q), a.pluginCatalog(q)]).then(([sk, mc, pl]) => {
        if (!alive) return
        setFound(
          uniqueItems([
            ...(sk.status === 'fulfilled' ? sk.value.map(fromSkill) : []),
            ...(mc.status === 'fulfilled' ? mc.value.items.map(fromMcp) : []),
            ...(pl.status === 'fulfilled' ? pl.value.items.map(fromPlugin) : [])
          ])
        )
      })
    }, 350)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [query])

  // Estrellas, último cambio y temas de GitHub de lo que se ve (el núcleo los guarda medio día).
  const shownRaw = found ?? base
  useEffect(() => {
    const a = api
    if (!a?.repoInfo && !a?.repoStars) return
    const missing = [...new Set(shownRaw.map((i) => i.repo).filter((x): x is string => !!x && !(x in info)))].slice(0, 60)
    if (!missing.length) return
    let alive = true
    const ask = a.repoInfo
      ? a.repoInfo(missing)
      : a.repoStars!(missing).then((v) => Object.fromEntries(Object.entries(v).map(([k, n]) => [k, { stars: n }])))
    ask.then((v) => alive && setInfo((prev) => ({ ...prev, ...v })), () => undefined)
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shownRaw])

  const withInfo = useMemo(
    () =>
      shownRaw.map((i) => {
        const r = i.repo ? info[i.repo] : undefined
        return r ? { ...i, stars: r.stars, pushedAt: r.pushedAt, tags: [...(i.tags ?? []), ...(r.topics ?? [])] } : i
      }),
    [shownRaw, info]
  )
  // Lo que deja ver la pestaña de tipo y el origen (las categorías se cuentan sobre esto).
  const inTab = useMemo(
    () => withInfo.filter((i) => (tab === 'all' || i.kind === tab) && (origin === 'all' || (origin === 'official') === i.verified)),
    [withInfo, tab, origin]
  )
  const cats = useMemo(() => categoryCounts(inTab), [inTab])
  const list = useMemo(() => sortStore(category ? inTab.filter((i) => categoriesOf(i).includes(category)) : inTab, sort), [inTab, category, sort])
  useEffect(() => setLimit(PAGE), [tab, origin, category, sort, found])
  const top = useMemo(() => (found || category ? [] : featured(inTab, tab === 'all' ? 2 : 6)), [inTab, found, category, tab])

  const isInstalled = (i: StoreItem): boolean => {
    const id = i.kind === 'skill' ? i.skill?.skillId || i.name : i.kind === 'mcp' ? i.mcp?.install?.id ?? i.name : i.plugin?.name ?? i.name
    return installed.has(`${i.kind}:${String(id).toLowerCase()}`)
  }

  async function install(i: StoreItem): Promise<void> {
    if (!api || busy) return
    if (!i.oneClick) {
      // Lleva claves o algo que poner a mano: se termina en Ajustes → Extensiones.
      onClose()
      openSettings('extensions')
      return
    }
    setBusy(i.key)
    setNote(null)
    try {
      if (i.skill) await api.installSkill(i.skill.source, i.skill.skillId)
      else if (i.mcp?.install) await api.saveMcpServer(i.mcp.install)
      else if (i.plugin) await api.installPlugin(i.plugin.marketplace, i.plugin.name)
      const id = i.kind === 'skill' ? i.skill?.skillId || i.name : i.kind === 'mcp' ? i.mcp?.install?.id ?? i.name : i.plugin?.name ?? i.name
      setInstalled((prev) => new Set(prev).add(`${i.kind}:${String(id).toLowerCase()}`))
      setNote(t('«{name}» instalado.', { name: i.name }))
    } catch (e) {
      setNote(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(null)
    }
  }

  async function installMod(): Promise<void> {
    if (!api || busy || !modLink.trim()) return
    setBusy('mod')
    setNote(null)
    try {
      setMods(await api.installModLink(modLink.trim()))
      setModLink('')
      setNote(t('Mod instalado.'))
    } catch (e) {
      setNote(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(null)
    }
  }

  const TABS: Array<{ id: Tab; label: string }> = [
    { id: 'all', label: t('Todo') },
    { id: 'skill', label: t('Habilidades') },
    { id: 'mcp', label: t('Extensiones MCP') },
    { id: 'plugin', label: t('Plugins') },
    { id: 'mods', label: t('Mods') }
  ]

  const card = (i: StoreItem, big = false) => {
    const Icon = KIND[i.kind].icon
    const done = isInstalled(i)
    return (
      <li key={i.key} className={cx(s.card, big && s.cardBig)}>
        <div className={s.cardTop}>
          <span className={cx(s.kindIcon, s[`k_${i.kind}`])} aria-hidden="true">
            <Icon size={big ? 20 : 16} />
          </span>
          <span className={s.cardHead}>
            <b className={s.name} title={i.name}>
              {i.name}
            </b>
            <span className={s.author}>
              <span className={s.authorName}>
                {i.author} · {KIND[i.kind].label()}
              </span>
              {i.verified && (
                <span className={s.official} title={t('Oficial')}>
                  <BadgeCheck size={12} aria-hidden="true" /> {t('Oficial')}
                </span>
              )}
            </span>
          </span>
        </div>
        <p className={s.desc}>{i.description || KIND[i.kind].label()}</p>
        <div className={s.cardFoot}>
          <span className={s.stats}>
            {i.stars != null && (
              <span title={t('Estrellas en GitHub')}>
                <Star size={12} aria-hidden="true" /> {compactCount(i.stars)}
              </span>
            )}
            {i.installs != null && (
              <span title={t('Instalaciones')}>
                <Download size={12} aria-hidden="true" /> {compactCount(i.installs)}
              </span>
            )}
          </span>
          <span className={s.actions}>
            {i.url && (
              <button type="button" className={cx(u.iconBtn, s.link)} aria-label={t('Ver en la web')} title={t('Ver en la web')} onClick={() => void api?.openExternal(i.url!)}>
                <ExternalLink size={14} />
              </button>
            )}
            {done ? (
              <span className={s.installed}>
                <Check size={13} aria-hidden="true" /> {t('Instalado')}
              </span>
            ) : (
              <button type="button" className={cx(u.btn, u.btnSm, i.oneClick && u.btnPrimary)} disabled={busy === i.key} onClick={() => void install(i)}>
                {i.oneClick ? (
                  busy === i.key ? t('Instalando…') : t('Instalar')
                ) : (
                  <>
                    <Settings2 size={13} aria-hidden="true" /> {t('Configurar')}
                  </>
                )}
              </button>
            )}
          </span>
        </div>
      </li>
    )
  }

  return toBody(
    <div className={r.backdrop} role="dialog" aria-modal="true" aria-labelledby="store-title" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={rz.ref} className={cx(r.dialog, g.dialog)} style={rz.style}>
        <header className={r.head} onDoubleClick={titleDoubleClick(rz)}>
          <Store size={20} aria-hidden="true" className={r.headIcon} />
          <div>
            <h2 id="store-title" className={r.title}>
              {t('Tienda')}
            </h2>
            <p className={r.subtitle}>{t('Habilidades, extensiones, plugins y mods para tu equipo de agentes, listos para instalar.')}</p>
          </div>
          <MaxButton rz={rz} />
          <button type="button" className={cx(u.iconBtn, r.close)} aria-label={t('Cerrar')} onClick={onClose}>
            <X size={18} />
          </button>
        </header>

        <div className={cx(g.body, s.body)}>
          <div className={g.bar}>
            <div className={g.tabs} role="tablist" aria-label={t('Tipo')}>
              {TABS.map((x) => (
                <button key={x.id} type="button" role="tab" aria-selected={tab === x.id} className={cx(g.tab, tab === x.id && g.tabOn)} onClick={() => setTab(x.id)}>
                  {x.label}
                </button>
              ))}
            </div>
          </div>
          {tab !== 'mods' && (
            <>
              <label className={s.mainSearch}>
                <Search size={18} aria-hidden="true" />
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('Buscar habilidades, extensiones y plugins')} aria-label={t('Buscar en la tienda')} />
                {query && (
                  <button type="button" className={u.iconBtn} aria-label={t('Borrar búsqueda')} onClick={() => setQuery('')}>
                    <X size={15} />
                  </button>
                )}
              </label>
              {cats.length > 0 && <CategoryRow cats={cats} value={category} onChange={setCategory} total={inTab.length} />}
            </>
          )}

          {note && (
            <p className={s.note} role="status">
              {note}
            </p>
          )}

          {tab === 'mods' ? (
            <div className={s.mods}>
              <section className={s.publish}>
                <h3 className={g.label}>{t('Instalar un mod desde un enlace')}</h3>
                <div className={s.modRow}>
                  <label className={g.search}>
                    <Link2 size={14} aria-hidden="true" />
                    <input value={modLink} onChange={(e) => setModLink(e.target.value)} placeholder="https://github.com/…" aria-label={t('Enlace del mod')} onKeyDown={(e) => e.key === 'Enter' && void installMod()} />
                  </label>
                  <button type="button" className={cx(u.btn, u.btnPrimary)} disabled={!modLink.trim() || busy === 'mod'} onClick={() => void installMod()}>
                    {busy === 'mod' ? t('Instalando…') : t('Instalar')}
                  </button>
                </div>
              </section>
              <section className={s.publish}>
                <h3 className={g.label}>
                  <Upload size={12} aria-hidden="true" /> {t('Publicar un mod')}
                </h3>
                <ol className={s.steps}>
                  <li>{t('Pide a kywai en el chat que te haga el mod (por ejemplo, «hazme un mod que…»).')}</li>
                  <li>{t('Sube su carpeta, con el archivo kywai-mod.json, a un repositorio público de GitHub.')}</li>
                  <li>{t('Comparte el enlace: cualquiera lo instala pegándolo arriba.')}</li>
                </ol>
              </section>
              <section>
                <h3 className={g.label}>{t('Tus mods')}</h3>
                {mods.length ? (
                  <ul className={s.grid} data-reflow="" data-stagger="">
                    {mods.map((m) => (
                      <li key={m.name} className={s.card}>
                        <div className={s.cardTop}>
                          <span className={cx(s.kindIcon, s.k_mod)} aria-hidden="true">
                            <Package size={16} />
                          </span>
                          <span className={s.cardHead}>
                            <b className={s.name}>{m.title || m.name}</b>
                            <span className={s.author}>{m.enabled ? t('Encendido') : t('Apagado')}</span>
                          </span>
                        </div>
                        <p className={s.desc}>{m.description}</p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className={g.empty}>{t('Aún no tienes mods.')}</p>
                )}
              </section>
            </div>
          ) : (
            <>
              {top.length > 0 && (
                <section>
                  <h3 className={g.label}>{t('Destacados')}</h3>
                  <ul className={cx(s.grid, s.gridBig)} data-reflow="" data-stagger="">{top.map((i) => card(i, true))}</ul>
                </section>
              )}
              <section>
                <div className={s.listHead}>
                  <h3 className={g.label}>
                    {category ? CATEGORY[category]() : found ? t('Resultados') : t('Todo')} · {list.length}
                  </h3>
                  <select className={g.select} value={origin} onChange={(e) => setOrigin(e.target.value as Origin)} aria-label={t('Origen')}>
                    <option value="all">{t('Oficial y comunidad')}</option>
                    <option value="official">{t('Solo oficial')}</option>
                    <option value="community">{t('Solo comunidad')}</option>
                  </select>
                  <select className={g.select} value={sort} onChange={(e) => setSort(e.target.value as StoreSort)} aria-label={t('Ordenar')}>
                    <option value="featured">{t('Destacados')}</option>
                    <option value="stars">{t('Más populares')}</option>
                    <option value="installs">{t('Más descargados')}</option>
                    <option value="recent">{t('Más recientes')}</option>
                    <option value="name">{t('Nombre')}</option>
                  </select>
                </div>
                {loading ? (
                  <SeDibuja forma="tarjetas" label={t('Cargando la tienda…')} />
                ) : list.length ? (
                  <>
                    <ul className={s.grid} data-reflow="" data-stagger="">{list.slice(0, limit).map((i) => card(i))}</ul>
                    {list.length > limit && (
                      <div className={s.more}>
                        <button type="button" className={cx(u.btn, u.btnSm)} onClick={() => setLimit((n) => n + PAGE)}>
                          {t('Ver más ({n})', { n: list.length - limit })}
                        </button>
                      </div>
                    )}
                  </>
                ) : (
                  <p className={g.empty}>{found || category ? t('Nada coincide con tu búsqueda.') : t('No se pudo cargar la tienda. Revisa la conexión a internet.')}</p>
                )}
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

/**
 * Las categorías (7 dic 2026): una fila de tarjetas con icono, nombre y cuántos hay, que se desliza de lado
 * (rueda, arrastre o las flechas) en vez de partirse en varias líneas.
 */
function CategoryRow({
  cats,
  value,
  onChange,
  total
}: {
  cats: Array<{ id: StoreCategory; n: number }>
  value: StoreCategory | null
  onChange: (c: StoreCategory | null) => void
  total: number
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [edge, setEdge] = useState({ start: true, end: false })
  const measure = (): void => {
    const el = ref.current
    if (!el) return
    setEdge({ start: el.scrollLeft < 4, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 })
  }
  useEffect(() => {
    measure()
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [cats.length])
  const slide = (dir: 1 | -1): void => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.8, behavior: 'smooth' })
  const tile = (id: StoreCategory | null, label: string, n: number, Icon: typeof Sparkles, color: string) => {
    const on = value === id
    return (
      <button
        key={id ?? 'todas'}
        type="button"
        className={cx(s.catTile, on && s.catTileOn)}
        style={{ '--cc': color } as CSSProperties}
        aria-pressed={on}
        onClick={() => onChange(id && on ? null : id)}
      >
        <span className={s.catIcon} aria-hidden="true">
          <Icon size={18} />
        </span>
        <span className={s.catText}>
          <b>{label}</b>
          <span>{n === 1 ? t('1 elemento') : t('{n} elementos', { n })}</span>
        </span>
      </button>
    )
  }
  return (
    <div className={cx(s.catWrap, !edge.start && s.fadeStart, !edge.end && s.fadeEnd)}>
      {!edge.start && (
        <button type="button" className={cx(s.catArrow, s.catArrowL)} aria-label={t('Anterior')} onClick={() => slide(-1)}>
          <ChevronLeft size={16} />
        </button>
      )}
      <div ref={ref} className={s.catRow} role="group" aria-label={t('Categorías')} onScroll={measure}>
        {tile(null, t('Todas'), total, LayoutGrid, 'var(--accent, #207efe)')}
        {cats.map((c) => tile(c.id, CATEGORY[c.id](), c.n, CATEGORY_LOOK[c.id].icon, CATEGORY_LOOK[c.id].color))}
      </div>
      {!edge.end && (
        <button type="button" className={cx(s.catArrow, s.catArrowR)} aria-label={t('Siguiente')} onClick={() => slide(1)}>
          <ChevronRight size={16} />
        </button>
      )}
    </div>
  )
}
