/**
 * Ajustes → Conectores → «Webs como API» (solo kywai Cloud, 1.38.0; rehecho en 1.121.0): qué webs sin API pueden leer los
 * agentes con API Anything (MIT). Todo apagado de serie: primero se acepta un aviso. Después, lo normal es «Añadir una
 * web»: se pega la página como se ve en el navegador, se toca lo que cambia, se escriben dos ejemplos más y se prueba.
 * Las webs ya preparadas (verdes y ámbar, con su semáforo) quedan plegadas debajo. Las rojas kywai no las ofrece.
 * El semáforo y los topes se imponen en el motor (src/main/webApi.ts).
 */
import { useEffect, useState } from 'react'
import { Globe } from 'lucide-react'
import { Fold } from './Fold'
import { api } from '@/lib/api'
import { t } from '@/lib/i18n'
import {
  WEBAPI_AMBARES,
  WEBAPI_REPO,
  WEBAPI_ROJAS,
  WEBAPI_VERDES,
  checkOwnExamples,
  ownCandidates,
  type WebApiLearnResult,
  type WebApiStatus,
  type WebApiTryResult
} from '@shared/webApi'
import { cx, errorText } from '../common/util'
import u from '../common/ui.module.css'
import s from './ConnectorsTab.module.css'
import w from './WebApiPart.module.css'

interface Shared {
  st: WebApiStatus
  setSt: (s: WebApiStatus) => void
  busy: boolean
  setBusy: (b: boolean) => void
  setError: (e: string) => void
}

export function WebApiPart() {
  const [st, setSt] = useState<WebApiStatus | null>(null)
  const [agree, setAgree] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true
    void api
      ?.webApiStatus?.()
      .then((r) => alive && setSt(r))
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [])

  // Mientras se aprende una web, se pregunta cada par de segundos cómo va.
  const learningNow = !!st?.aprendiendo
  useEffect(() => {
    if (!learningNow) return
    const timer = setInterval(() => {
      void api
        ?.webApiStatus?.()
        .then((r) => setSt(r))
        .catch(() => undefined)
    }, 2000)
    return () => clearInterval(timer)
  }, [learningNow])

  if (!st) return null
  // Fuera de kywai Cloud no hay nada que encender, pero se avisa de que existe.
  if (!st.cloud) {
    return (
      <>
        <Fold title={t('Webs como API')} icon={<Globe size={18} />} summary={t('Solo en kywai Cloud')}>
        <div className={s.card}>
          <p className={s.desc}>{t('En kywai Cloud, tus agentes leen datos de webs que no tienen API (vuelos, valoraciones, precios…) sin abrir un navegador. Aquí no está disponible.')}</p>
        </div>
        </Fold>
      </>
    )
  }

  const save = async (aceptado: boolean, sitios: string[], propiasOn?: string[]): Promise<void> => {
    setBusy(true)
    setError('')
    try {
      setSt(await api!.webApiSave({ aceptado, sitios, ...(propiasOn ? { propiasOn } : {}) }))
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  const toggle = (site: string): void => {
    const on = st.sitios.includes(site)
    void save(true, on ? st.sitios.filter((x) => x !== site) : [...st.sitios, site])
  }
  const chip = (site: string, kind: 'verde' | 'ambar') => {
    const on = st.sitios.includes(site)
    return (
      <button key={site} type="button" className={cx(w.chip, kind === 'verde' ? w.verde : w.ambar, on && w.on)} aria-pressed={on} disabled={busy} onClick={() => toggle(site)}>
        {site}
      </button>
    )
  }
  const shared: Shared = { st, setSt, busy, setBusy, setError }

  return (
    <>
      <Fold title={t('Webs como API')} icon={<Globe size={18} />} summary={st.aceptado ? t('Hoy: {n} de {max} llamadas', { n: st.usoHoy, max: st.tope }) : t('Apagado')}>
      <div className={s.card}>
        <p className={s.desc}>{t('Tus agentes leen datos de webs que no tienen API (vuelos, valoraciones, menciones, precios…) sin abrir un navegador. Solo lecturas, sin tu cuenta ni tus contraseñas, y las llamadas salen de tu espacio.')}</p>
        {!st.aceptado ? (
          <>
            <div className={w.notice} role="note">
              {t('Los agentes leerán webs de terceros por ti, como si abrieran su página. Las condiciones de cada web pueden limitar el acceso automático: tú decides qué webs enciendes y cómo usas lo que leen. kywai no ofrece las webs que más lo restringen.')}
            </div>
            <label className={w.agree}>
              <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
              <span>{t('Lo entiendo y asumo la responsabilidad de las webs que encienda.')}</span>
            </label>
            <div>
              <button type="button" className={cx(u.btn, u.btnPrimary)} disabled={!agree || busy} onClick={() => void save(true, [])}>
                {t('Activar Webs como API')}
              </button>
            </div>
          </>
        ) : (
          <>
            <AddWeb {...shared} />
            <MyWebs {...shared} />
            <details className={w.fold}>
              <summary>{t('Webs ya preparadas ({n})', { n: WEBAPI_VERDES.length + WEBAPI_AMBARES.length })}</summary>
              <div className={w.foldBody}>
                <div>
                  <div className={w.groupName}>
                    <span className={cx(w.dot, w.dotVerde)} aria-hidden="true" />
                    {t('Datos abiertos y públicos')}
                  </div>
                  <div className={w.chips}>{WEBAPI_VERDES.map((x) => chip(x, 'verde'))}</div>
                </div>
                <div>
                  <div className={w.groupName}>
                    <span className={cx(w.dot, w.dotAmbar)} aria-hidden="true" />
                    {t('Webs comerciales o de contenido: sus condiciones suelen limitar el acceso automático. Enciende solo las que necesites.')}
                  </div>
                  <div className={w.chips}>{WEBAPI_AMBARES.map((x) => chip(x, 'ambar'))}</div>
                </div>
                <div>
                  <div className={w.groupName}>
                    <span className={cx(w.dot, w.dotRojo)} aria-hidden="true" />
                    {t('Redes sociales, buscadores y tiendas con anti-bots: kywai no las ofrece.')}
                  </div>
                  <div className={w.chips}>
                    {WEBAPI_ROJAS.map((x) => (
                      <span key={x} className={cx(w.chip, w.rojo)} title={t('No disponible')}>
                        {x}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </details>
            <div className={s.row}>
              <button type="button" className={u.btn} disabled={busy} onClick={() => void save(false, [])}>
                {t('Apagar Webs como API')}
              </button>
            </div>
          </>
        )}
        {error && (
          <div className={s.error} role="alert">
            {error}
          </div>
        )}
        <p className={s.hint}>
          {t('Funciona con API Anything (licencia MIT, © 2026 Tianjun Zheng): {repo}. Solo HTTP simple, hasta {max} llamadas al día por cuenta.', { repo: WEBAPI_REPO.replace('https://', ''), max: st.tope })}
        </p>
      </div>
      </Fold>
    </>
  )
}

/** Los campos de lo que devuelve una web, en una tabla corta, y para elegir cuáles se quedan (los agentes verán solo esos). */
function Preview({ site, res, selected, onChange, busy }: { site: string; res: Pick<WebApiTryResult, 'campos' | 'filas' | 'total'>; selected: string[]; onChange: (site: string, campos: string[]) => void; busy: boolean }) {
  const campos = res.campos ?? []
  if (campos.length === 0) return null
  const kept = selected.length === 0 ? campos : campos.filter((c) => selected.includes(c))
  const flip = (c: string): void => {
    const next = kept.includes(c) ? kept.filter((x) => x !== c) : campos.filter((x) => kept.includes(x) || x === c)
    if (next.length === 0) return
    onChange(site, next.length === campos.length ? [] : next)
  }
  return (
    <div className={w.preview}>
      <div className={w.tableWrap}>
        <table className={w.table}>
          <thead>
            <tr>
              {kept.map((c) => (
                <th key={c}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(res.filas ?? []).map((f, i) => (
              <tr key={i}>
                {kept.map((c) => (
                  <td key={c}>{f[c]}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className={s.hint}>{t('Resultados en total: {n}', { n: res.total ?? 0 })}</div>
      <div className={w.groupName}>{t('Qué datos usar (toca para quitar o poner):')}</div>
      <div className={w.chips}>
        {campos.map((c) => (
          <button key={c} type="button" className={cx(w.chip, w.propia, kept.includes(c) && w.on)} aria-pressed={kept.includes(c)} disabled={busy} onClick={() => flip(c)}>
            {c}
          </button>
        ))}
      </div>
    </div>
  )
}

/**
 * «Añadir una web», lo más corto posible: se pega una página con un ejemplo real, kywai decide solo qué parte cambia
 * (se puede cambiar con un enlace pequeño) y se escriben dos ejemplos más. Sin llaves, sin nombres técnicos.
 */
function AddWeb({ st, setSt, busy, setBusy, setError }: Shared) {
  const [pasted, setPasted] = useState('')
  const [pick, setPick] = useState(0)
  const [more, setMore] = useState<[string, string]>(['', ''])
  const cands = pasted.trim() ? ownCandidates(pasted) : null
  const list = Array.isArray(cands) ? cands : []
  const c = list[Math.min(pick, Math.max(0, list.length - 1))]
  const ejemplos = c ? { [c.param]: [c.valor, more[0].trim(), more[1].trim()] } : {}
  const ready = !!c && !checkOwnExamples([c.param], ejemplos)
  const learning = !!st.aprendiendo

  const learn = async (): Promise<void> => {
    if (!c || !ready) return
    setBusy(true)
    setError('')
    try {
      setSt(await api!.webApiLearn({ plantilla: c.plantilla, ejemplos }))
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <div className={w.groupName}>
        <span className={cx(w.dot, w.dotPropia)} aria-hidden="true" />
        {t('Añadir una web')}
      </div>
      {!st.navegador ? (
        <p className={s.hint}>{t('Este espacio aún no lleva el navegador para aprender webs nuevas: llega al actualizar kywai Cloud.')}</p>
      ) : (
        <div className={w.form}>
          <div className={w.step}>
            <span className={w.stepNum}>1</span>
            <span>{t('Haz una búsqueda en la web y pega aquí la dirección.')}</span>
          </div>
          <input
            className={w.input}
            type="url"
            inputMode="url"
            value={pasted}
            disabled={learning}
            placeholder="https://lobste.rs/search?q=rust"
            aria-label={t('Dirección de la página')}
            onChange={(e) => {
              setPasted(e.target.value)
              setPick(0)
            }}
          />
          {typeof cands === 'string' && <div className={s.error}>{t(cands)}</div>}
          {c && (
            <>
              <div className={w.step}>
                <span className={w.stepNum}>2</span>
                <span>{t('Escribe otras dos búsquedas distintas, parecidas a «{valor}».', { valor: c.valor })}</span>
              </div>
              <div className={w.examples}>
                {[0, 1].map((i) => (
                  <input
                    key={i}
                    className={w.input}
                    value={more[i]}
                    disabled={learning}
                    maxLength={60}
                    aria-label={t('Otra búsqueda {n}', { n: i + 1 })}
                    placeholder={t('Otra búsqueda {n}', { n: i + 1 })}
                    onChange={(e) => setMore((cur) => (i === 0 ? [e.target.value, cur[1]] : [cur[0], e.target.value]))}
                  />
                ))}
              </div>
              <div className={s.row}>
                <button type="button" className={cx(u.btn, u.btnPrimary)} disabled={!ready || busy || learning || st.aprendidasHoy >= st.topeAprender} onClick={() => void learn()}>
                  {learning ? t('Aprendiendo…') : t('Aprender y probar')}
                </button>
                <span className={s.hint}>{t('{n} de {max} webs aprendidas hoy', { n: st.aprendidasHoy, max: st.topeAprender })}</span>
              </div>
              {list.length > 1 && (
                <details className={w.detail}>
                  <summary>{t('¿«{valor}» no es lo que cambia?', { valor: c.valor })}</summary>
                  <div className={w.chips}>
                    {list.map((x, i) => (
                      <button key={x.id} type="button" className={cx(w.chip, w.propia, x === c && w.on)} aria-pressed={x === c} disabled={learning} onClick={() => setPick(i)}>
                        {x.valor}
                      </button>
                    ))}
                  </div>
                </details>
              )}
            </>
          )}
          {learning && <p className={s.hint}>{t('Abriendo {host} en un navegador del espacio. Tarda unos segundos.', { host: st.aprendiendo?.host ?? '' })}</p>}
          {st.ultimo && !learning && <LearnOutcome {...{ st, setSt, busy, setBusy, setError }} res={st.ultimo} />}
        </div>
      )}
    </div>
  )
}

/** Lo que pasó al aprender: o la tabla de lo leído, o por qué no se pudo (con el detalle del motor plegado). */
function LearnOutcome({ st, setSt, busy, setBusy, setError, res }: Shared & { res: WebApiLearnResult }) {
  const own = res.sitio ? st.propias.find((p) => p.sitio === res.sitio) : undefined
  return (
    <div className={res.ok ? w.okBox : s.error} role="status">
      <div>{res.ok ? t('Listo, funciona. Esto es lo que lee de {host}:', { host: res.host }) : t(res.texto)}</div>
      {res.ok && res.sitio && (
        <Preview
          site={res.sitio}
          res={res}
          selected={own?.campos ?? []}
          busy={busy}
          onChange={(site, campos) => void setFields(site, campos, setSt, setBusy, setError)}
        />
      )}
      {!res.ok && res.detalle && (
        <details className={w.detail}>
          <summary>{t('Detalle técnico')}</summary>
          <code className={w.sample}>{res.detalle}</code>
        </details>
      )}
    </div>
  )
}

async function setFields(site: string, campos: string[], setSt: (s: WebApiStatus) => void, setBusy: (b: boolean) => void, setError: (e: string) => void): Promise<void> {
  setBusy(true)
  setError('')
  try {
    setSt(await api!.webApiFields(site, campos))
  } catch (e) {
    setError(errorText(e))
  } finally {
    setBusy(false)
  }
}

/** «Tus webs»: las que ya enseñaste. Encender o apagar, probar con su ejemplo (se ve lo que devuelve) y quitar. */
function MyWebs({ st, setSt, busy, setBusy, setError }: Shared) {
  const [tries, setTries] = useState<Record<string, WebApiTryResult | 'busy'>>({})
  if (st.propias.length === 0) return null

  const run = async (fn: () => Promise<WebApiStatus | void>): Promise<void> => {
    setBusy(true)
    setError('')
    try {
      const r = await fn()
      if (r) setSt(r)
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  const toggle = (site: string): Promise<void> =>
    run(() => {
      const on = st.propias.filter((p) => p.encendida && p.sitio !== site).map((p) => p.sitio)
      if (!st.propias.find((p) => p.sitio === site)?.encendida) on.push(site)
      return api!.webApiSave({ aceptado: true, sitios: st.sitios, propiasOn: on })
    })
  const probar = async (site: string): Promise<void> => {
    setTries((cur) => ({ ...cur, [site]: 'busy' }))
    setError('')
    try {
      const r = await api!.webApiTry(site)
      setTries((cur) => ({ ...cur, [site]: r }))
      setSt(await api!.webApiStatus())
    } catch (e) {
      setTries((cur) => {
        const { [site]: _drop, ...rest } = cur
        return rest
      })
      setError(errorText(e))
    }
  }
  const forget = (site: string): Promise<void> =>
    run(async () => {
      setTries((cur) => {
        const { [site]: _drop, ...rest } = cur
        return rest
      })
      return api!.webApiForget(site)
    })

  return (
    <div>
      <div className={w.groupName}>{t('Tus webs')}</div>
      <ul className={w.ownList}>
        {st.propias.map((p) => {
          const tr = tries[p.sitio]
          return (
            <li key={p.sitio} className={w.ownRow}>
              <div className={w.ownHead}>
                <button type="button" className={cx(w.chip, w.propia, p.encendida && w.on)} aria-pressed={p.encendida} disabled={busy} onClick={() => void toggle(p.sitio)} title={p.plantilla}>
                  {p.host}
                </button>
                <span className={s.hint}>{p.encendida ? t('Encendida') : t('Apagada')}</span>
                <button type="button" className={u.btn} disabled={busy || tr === 'busy' || !p.ejemplo} onClick={() => void probar(p.sitio)}>
                  {tr === 'busy' ? t('Probando…') : t('Probar')}
                </button>
                <button type="button" className={w.forget} disabled={busy} aria-label={t('Quitar esta web')} title={t('Quitar esta web')} onClick={() => void forget(p.sitio)}>
                  ×
                </button>
              </div>
              {tr && tr !== 'busy' && (
                <div className={tr.ok ? w.okBox : s.error} role="status">
                  <div>{t(tr.texto)}</div>
                  {tr.ok && <Preview site={p.sitio} res={tr} selected={p.campos ?? []} busy={busy} onChange={(site, campos) => void setFields(site, campos, setSt, setBusy, setError)} />}
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
