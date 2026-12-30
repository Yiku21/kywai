import { useCallback, useEffect, useId, useState } from 'react'
import { LoaderCircle, Network, RefreshCw } from 'lucide-react'
import type { ProjectMapStatus } from '@shared/types'
import { useCowork } from '@/store/cowork'
import { api } from '@/lib/api'
import { compactTokens } from '@/lib/usageStats'
import { cx, errorText } from '../common/util'
import u from '../common/ui.module.css'
import v from './Views.module.css'
import s from './ProjectMapSection.module.css'
import { locale, t } from '@/lib/i18n'

const when = (ts: number): string => new Date(ts).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const num = (n: number): string => n.toLocaleString(locale())

/**
 * Pestaña Memoria → «Mapa del proyecto» (projectMap.ts): el mapa del código que consultan los agentes, verlo como un
 * grafo, crearlo o ponerlo al día, y lo que ha ahorrado.
 */
export function ProjectMapSection({ projectId }: { projectId: string }) {
  const [map, setMap] = useState<ProjectMapStatus | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const openPreview = useCowork((st) => st.openPreview)
  const id = useId()

  const load = useCallback(async () => {
    if (!api?.projectMapStatus || !projectId) return setMap(null)
    try {
      setMap(await api.projectMapStatus(projectId))
    } catch {
      setMap(null)
    }
  }, [projectId])

  useEffect(() => {
    void load()
  }, [load])

  // Mientras se crea (al empezar un encargo o desde otro dispositivo), se mira cada pocos segundos.
  useEffect(() => {
    if (map?.state !== 'building') return
    const timer = window.setInterval(() => void load(), 4000)
    return () => window.clearInterval(timer)
  }, [map?.state, load])

  if (!map || !api?.buildProjectMap) return null

  async function build(): Promise<void> {
    setBusy(true)
    setError(null)
    try {
      setMap(await api!.buildProjectMap!(projectId))
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  const working = busy || map.state === 'building'
  const ready = map.state === 'ready'
  let text: string
  if (working) text = ready ? t('Poniendo el mapa al día…') : t('Creando el mapa del código (la primera vez tarda un minuto o dos)…')
  else if (ready)
    text =
      map.nodes != null && map.edges != null
        ? t('{nodes} piezas y {edges} conexiones en {groups} grupos. Al día: {when}.', { nodes: num(map.nodes), edges: num(map.edges), groups: num(map.groups ?? 0), when: map.builtAt ? when(map.builtAt) : '—' })
        : t('Listo. Al día: {when}.', { when: map.builtAt ? when(map.builtAt) : '—' })
  else if (map.state === 'missing')
    text = map.auto
      ? t('Este proyecto tiene {n} archivos de código: el mapa se crea solo en el próximo encargo, o ahora con el botón.', { n: num(map.codeFiles ?? 0) })
      : t('Este proyecto tiene {n} archivos de código. El mapa automático está apagado (Ajustes › Agentes), pero puedes crearlo con el botón.', { n: num(map.codeFiles ?? 0) })
  else if (map.state === 'small') text = t('Con {n} archivos de código no hace falta: se crea solo a partir de {min}. Puedes crearlo igual.', { n: num(map.codeFiles ?? 0), min: num(map.minFiles) })
  else if (map.state === 'no-code') text = t('Este proyecto no tiene código que mapear (solo documentos u otros archivos). El mapa es para proyectos de programación: si añades código, se crea solo.')
  else if (map.state === 'needs-uv') text = t('Para crear el mapa hace falta uv en el equipo donde trabajan los agentes (instala Graphify sin tocar tu Python): astral.sh/uv')
  else text = t('No se pudo crear el mapa: {error}', { error: map.error ?? '' })

  return (
    <section className={v.section} aria-labelledby={id}>
      <h3 className={u.sectionLabel} id={id}>
        {t('Mapa del proyecto')}
      </h3>
      <div className={s.card}>
        <span className={s.icon} aria-hidden="true">
          {working ? <LoaderCircle size={18} className={s.spin} /> : <Network size={18} />}
        </span>
        <div className={s.body}>
          <p className={s.text}>{text}</p>
          {ready && (
            <p className={s.saved}>
              {map.queries > 0
                ? t('Los agentes lo han consultado {n} veces: unos {tokens} tokens ahorrados (estimado).', { n: num(map.queries), tokens: compactTokens(map.savedTokens) })
                : t('Los agentes lo consultan con «consultar_mapa» antes de abrir archivos. Aquí verás lo que ahorran.')}
            </p>
          )}
          {error && (
            <p className={s.error} role="alert">
              {error}
            </p>
          )}
          <div className={s.actions}>
            {ready && map.view && (
              <button
                type="button"
                className={cx(u.btn, u.btnSm, u.btnPrimary)}
                onClick={() => openPreview([{ projectId, relPath: map.view!, name: t('Mapa del proyecto'), mime: 'text/html' }])}
              >
                <Network size={13} aria-hidden="true" />
                {t('Ver el mapa')}
              </button>
            )}
            {map.state !== 'needs-uv' && !(map.state === 'no-code' && !map.codeFiles) && (
              <button type="button" className={cx(u.btn, u.btnSm, ready ? u.btnGhost : u.btnPrimary)} disabled={working} onClick={() => void build()}>
                <RefreshCw size={13} aria-hidden="true" />
                {ready ? t('Poner al día') : map.state === 'error' || map.state === 'no-code' ? t('Reintentar') : t('Crear el mapa')}
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
