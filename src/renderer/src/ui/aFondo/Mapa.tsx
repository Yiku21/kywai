import { useEffect, useMemo, useState, type KeyboardEvent } from 'react'
import { ArrowDownRight, ArrowUpLeft, BookOpen, Search } from 'lucide-react'
import { AFONDO_FILAS, type AFondoBloque, type AFondoCita, type AFondoFila, type AFondoMapa } from '@shared/aFondo'
import { api } from '@/lib/api'
import { locale, t } from '@/lib/i18n'
import { cx, errorText } from '../common/util'
import u from '../common/ui.module.css'
import { Citas } from './Texto'
import s from './AFondo.module.css'

const FILA: Record<AFondoFila, () => [string, string]> = {
  empieza: () => [t('Empieza aquí'), t('Por donde arranca: ninguna otra la usa')],
  medio: () => [t('En medio'), t('Usan otras partes y otras las usan')],
  base: () => [t('La base'), t('Las demás se apoyan en esto')],
  aparte: () => [t('Por su cuenta'), t('No se ve ninguna conexión con las demás')]
}
const num = (n: number): string => n.toLocaleString(locale())

/** El mapa en palabras, sin nombrar lo que no hay. */
function frase(n: (f: AFondoFila) => number): string {
  const [a, b, c, d] = AFONDO_FILAS.map(n)
  return [
    a && (a === 1 ? t('Empieza en una parte.') : t('Empieza en {n} partes.', { n: a })),
    b && (b === 1 ? t('Una está en medio.') : t('{n} están en medio.', { n: b })),
    c && (c === 1 ? t('Se apoya en una.') : t('Se apoya en {n}.', { n: c })),
    d && (d === 1 ? t('Una va por su cuenta.') : t('{n} van por su cuenta.', { n: d }))
  ]
    .filter(Boolean)
    .join(' ')
}

/** El mapa del código: cada bloque es una parte, más ancho cuantas más líneas, y colocado según quién usa a quién. */
export function Mapa({ id, version, onPagina, onCita }: { id: string; version: string; onPagina: (id: string) => void; onCita: (c: AFondoCita) => void }) {
  const [mapa, setMapa] = useState<AFondoMapa | null>(null)
  const [fallo, setFallo] = useState('')
  const [elegido, setElegido] = useState<string | null>(null)
  const [busca, setBusca] = useState('')
  useEffect(() => {
    let vivo = true
    api?.aFondoMapa?.(id).then((m) => vivo && (setMapa(m), setFallo('')), (e) => vivo && setFallo(errorText(e)))
    return () => {
      vivo = false
    }
  }, [id, version])

  const porId = useMemo(() => new Map(mapa?.bloques.map((b) => [b.id, b])), [mapa])
  const q = busca.trim().toLowerCase()
  const hallados = useMemo(() => (q && mapa ? mapa.bloques.flatMap((b) => b.archivos.filter((a) => a.toLowerCase().includes(q)).map((ruta) => ({ ruta, b }))) : []), [q, mapa])
  // Las flechas pasan de una parte a otra; Escape la suelta.
  const mover = (e: KeyboardEvent<HTMLElement>): void => {
    if (e.key === 'Escape' && elegido) return setElegido(null)
    const paso = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
    if (!paso) return
    const todos = [...e.currentTarget.querySelectorAll<HTMLElement>('[data-bloque]')]
    const i = todos.indexOf(document.activeElement as HTMLElement)
    if (i < 0) return
    e.preventDefault()
    todos[i + paso]?.focus()
  }
  if (fallo) return <p className={s.aviso} role="alert">{fallo}</p>
  if (!mapa) return <p className={s.pista}>{t('Leyendo el código…')}</p>

  const cuantos = (f: AFondoFila): number => mapa.bloques.filter((b) => b.fila === f).length
  const actual = elegido ? porId.get(elegido) : undefined
  const con = new Set(hallados.map((h) => h.b.id))
  const relacion = (b: AFondoBloque): string | undefined =>
    q ? (con.has(b.id) ? 'si' : 'no') : !actual ? undefined : b.id === actual.id ? 'elegido' : actual.usa.includes(b.id) || actual.usadoPor.includes(b.id) ? 'si' : 'no'
  const nombre = (b: AFondoBloque): string => b.nombre || t('(raíz)')

  return (
    <div className={s.mapa} onKeyDown={mover}>
      <header className={s.mapaCabeza}>
        <div>
          <h1>{t('Mapa del código')}</h1>
          <p className={s.pista}>
            {t('{archivos} archivos y {lineas} líneas.', { archivos: num(mapa.archivos), lineas: num(mapa.lineas) })}{' '}
{frase(cuantos)}
          </p>
        </div>
        <label className={s.buscar}>
          <Search size={14} aria-hidden="true" />
          <input type="search" value={busca} placeholder={t('Buscar un archivo')} aria-label={t('Buscar un archivo')} onChange={(e) => setBusca(e.target.value)} />
        </label>
      </header>
      {q && (
        <div className={s.hallados}>
          {hallados.length ? <Citas rutas={hallados.slice(0, 30).map((h) => h.ruta)} onCita={onCita} /> : <p className={s.pista}>{t('Ningún archivo se llama así.')}</p>}
          {hallados.length > 30 && <p className={s.pista}>{t('Y {n} más.', { n: num(hallados.length - 30) })}</p>}
        </div>
      )}
      {actual && !q && (
        <section className={s.ficha} aria-label={nombre(actual)}>
          <header>
            <h2>{nombre(actual)}</h2>
            {actual.pagina && (
              <button type="button" className={cx(u.btn, u.btnSm)} onClick={() => onPagina(actual.pagina!)}>
                <BookOpen size={13} aria-hidden="true" />
                {t('Leer su página')}
              </button>
            )}
          </header>
          {([['usa', ArrowDownRight, t('Usa')], ['usadoPor', ArrowUpLeft, t('La usan')]] as const).map(
            ([k, Icono, titulo]) =>
              actual[k].length > 0 && (
                <p key={k} className={s.relacion}>
                  <Icono size={14} aria-hidden="true" />
                  <span>{titulo}</span>
                  {actual[k].map((x) => (
                    <button key={x} type="button" onClick={() => setElegido(x)}>
                      {nombre(porId.get(x)!)}
                    </button>
                  ))}
                </p>
              )
          )}
          <details>
            <summary>{t('Archivos ({n})', { n: num(actual.archivos.length) })}</summary>
            <div className={s.hallados}>
              <Citas rutas={actual.archivos.slice(0, 80)} onCita={onCita} />
              {actual.archivos.length > 80 && <p className={s.pista}>{t('Y {n} más.', { n: num(actual.archivos.length - 80) })}</p>}
            </div>
          </details>
        </section>
      )}
      {AFONDO_FILAS.filter((f) => cuantos(f)).map((f) => (
        <section key={f} className={s.fila} data-fila={f}>
          <h2>
            {FILA[f]()[0]}
            <span>{FILA[f]()[1]}</span>
          </h2>
          <div className={s.bloques}>
            {mapa.bloques
              .filter((b) => b.fila === f)
              .map((b) => (
                <button key={b.id} type="button" data-bloque="" className={s.bloque} data-relacion={relacion(b)} aria-pressed={b.id === elegido} title={nombre(b)} style={{ flexGrow: Math.max(1, Math.round(Math.sqrt(b.lineas))) }} onClick={() => setElegido(b.id === elegido ? null : b.id)}>
                  <strong>{nombre(b)}</strong>
                  <small>{t('{n} líneas', { n: num(b.lineas) })}</small>
                  {b.descripcion && <span>{b.descripcion}</span>}
                </button>
              ))}
          </div>
        </section>
      ))}
    </div>
  )
}
