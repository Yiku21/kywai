import { useEffect, useId, useMemo, useState } from 'react'
import { Hammer, LoaderCircle, Search, X } from 'lucide-react'
import { BUILD_CATEGORIES, BUILD_TIME, buildPrompt, findApps, yearlySaving, type BuildApp, type BuildData } from '@shared/hazloConKywai'
import { useEscape } from '../common/hooks'
import { cx } from '../common/util'
import u from '../common/ui.module.css'
import r from '../header/RemoteAccess.module.css'
import s from './BuildGallery.module.css'
import { t } from '@/lib/i18n'
import { toBody } from '../common/toBody'
import { MaxButton, titleDoubleClick, useResizableWin } from '../common/ResizableWin'

/**
 * «Hazlo con kywai»: las apps de pago que el equipo puede construirte (datos de Can I Vibecode It, MIT). Un toque en
 * «Construir» manda el encargo al chat del proyecto. Los datos se cargan al abrir (unos 350 KB).
 */
export function BuildGallery({ onClose, onBuild }: { onClose: () => void; onBuild: (app: BuildApp, text: string) => Promise<boolean> }) {
  const id = useId()
  // Se estira desde los bordes y esquinas, se maximiza y recuerda su tamaño (ResizableWin.tsx).
  const rz = useResizableWin('galeria')
  const [data, setData] = useState<BuildData | null>(null)
  const [query, setQuery] = useState('')
  const [cat, setCat] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  useEscape(true, onClose)

  useEffect(() => {
    let alive = true
    void import('@shared/hazloConKywai.json').then((m) => alive && setData((m.default ?? m) as BuildData))
    return () => {
      alive = false
    }
  }, [])

  const apps = data?.apps ?? []
  const cats = useMemo(() => {
    const n = new Map<string, number>()
    for (const a of apps) n.set(a.category, (n.get(a.category) ?? 0) + 1)
    return [...n.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k)
  }, [apps])
  const list = useMemo(() => findApps(apps, query, cat), [apps, query, cat])

  async function build(a: BuildApp): Promise<void> {
    setBusy(a.slug)
    try {
      if (await onBuild(a, buildPrompt(a))) onClose()
    } finally {
      setBusy(null)
    }
  }

  return toBody(
    <div className={r.backdrop} role="dialog" aria-modal="true" aria-labelledby={`${id}-title`} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={rz.ref} className={cx(r.dialog, s.gallery)} style={rz.style}>
        <header className={r.head} onDoubleClick={titleDoubleClick(rz)}>
          <Hammer size={20} aria-hidden="true" className={r.headIcon} />
          <div>
            <h2 id={`${id}-title`} className={r.title}>
              {t('Hazlo con kywai')}
            </h2>
            <p className={r.subtitle}>
              {data
                ? t('{n} apps de pago que tu equipo puede construirte para dejar de pagarlas (hasta {money} $ al año). Elige una y pulsa «Construir».', {
                    n: apps.length,
                    money: yearlySaving(apps).toLocaleString()
                  })
                : t('Cargando las apps…')}
            </p>
          </div>
          <MaxButton rz={rz} />
          <button type="button" className={cx(u.iconBtn, r.close)} aria-label={t('Cerrar')} onClick={onClose}>
            <X size={18} />
          </button>
        </header>

        <div className={s.tools}>
          <label className={s.search} htmlFor={`${id}-q`}>
            <Search size={14} aria-hidden="true" />
            <input
              id={`${id}-q`}
              value={query}
              autoFocus
              placeholder={t('Busca una app que pagas: Linktree, Granola, YNAB…')}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <div className={s.cats} role="group" aria-label={t('Categorías')}>
            <button type="button" className={cx(s.cat, !cat && s.catOn)} aria-pressed={!cat} onClick={() => setCat('')}>
              {t('Todas')}
            </button>
            {cats.map((c) => (
              <button key={c} type="button" className={cx(s.cat, cat === c && s.catOn)} aria-pressed={cat === c} onClick={() => setCat(cat === c ? '' : c)}>
                {BUILD_CATEGORIES[c] ? t(BUILD_CATEGORIES[c]) : c}
              </button>
            ))}
          </div>
        </div>

        {!data ? (
          <p className={s.empty}>
            <LoaderCircle size={16} aria-hidden="true" className={u.spin} />
          </p>
        ) : list.length === 0 ? (
          <p className={s.empty}>{t('Ninguna app coincide. Prueba con otro nombre o quita la categoría.')}</p>
        ) : (
          <ul className={s.list}>
            {list.map((a) => (
              <li key={a.slug} className={s.card}>
                <div className={s.cardHead}>
                  <div className={s.cardName}>
                    <b>{a.name}</b>
                    <span className={s.meta}>
                      {a.price ? t('{price} $/mes', { price: a.price }) : t('precio variable')} · {t(BUILD_TIME[a.time])}
                    </span>
                  </div>
                  <button type="button" className={cx(u.btn, u.btnSm, u.btnPrimary)} disabled={!!busy} onClick={() => void build(a)}>
                    {busy === a.slug ? <LoaderCircle size={13} aria-hidden="true" className={u.spin} /> : <Hammer size={13} aria-hidden="true" />}
                    <span>{t('Construir')}</span>
                  </button>
                </div>
                <p className={s.tagline} lang="en">
                  {a.tagline}
                </p>
                <button type="button" className={s.more} aria-expanded={open === a.slug} onClick={() => setOpen(open === a.slug ? null : a.slug)}>
                  {open === a.slug ? t('Menos detalles') : t('Qué hace y qué pierdes')}
                </button>
                {open === a.slug && (
                  <div className={s.details} lang="en">
                    <p>{a.builds}</p>
                    {a.needs.length > 0 && (
                      <p>
                        <b lang="es">{t('Necesita:')}</b> {a.needs.join(' · ')}
                      </p>
                    )}
                    {a.lose.length > 0 && (
                      <p>
                        <b lang="es">{t('Pierdes:')}</b> {a.lose.join(' · ')}
                      </p>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        <p className={s.credit}>
          {t('Datos de')}{' '}
          <a href="https://canivibecodeit.com" target="_blank" rel="noreferrer">
            Can I Vibecode It
          </a>{' '}
          (MIT).
        </p>
      </div>
      {rz.grips}
    </div>
  )
}
