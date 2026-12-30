import type { CSSProperties } from 'react'
import { fileWatchers, inkFor, presenceVerb, type PresenceKind } from '@shared/livePresence'
import { useCowork } from '@/store/cowork'
import { useLivePresenceOn } from '@/lib/livePresencePref'
import { useLivePresence } from '@/lib/useLivePresence'
import { t } from '@/lib/i18n'
import { cx } from '../common/util'
import s from './LiveFileCursors.module.css'

/**
 * Sobre el visor de un archivo: quién lo está tocando ahora (cursor de su color con su nombre y «editando») y quién
 * pasó hace poco. Si hay alguien con el cursor puesto, el borde del visor se tiñe de su color. Sale de lo que los
 * agentes ya cuentan (shared/livePresence.ts); sin nadie en este archivo no se pinta nada.
 */
export function LiveFileCursors({ relPath }: { relPath: string }) {
  const on = useLivePresenceOn()
  const reduced = useCowork((st) => st.reducedEffects)
  const { presence, tasks, now } = useLivePresence()
  if (!on || presence.length === 0) return null
  const watchers = fileWatchers(presence, tasks, relPath, now)
  if (watchers.length === 0) return null
  const here = watchers.filter((w) => w.mode === 'now')
  return (
    <div className={cx(s.layer, here.length > 0 && !reduced && s.glow)} style={here[0] ? ({ '--c': here[0].color } as CSSProperties) : undefined} data-testid="live-file-cursors">
      <ul className={s.tags} aria-label={t('Quién está en este archivo')}>
        {watchers.map((w) => (
          <li key={w.agentId} className={cx(s.tag, w.mode === 'recent' && s.recent)} style={{ '--c': w.color, '--ink': inkFor(w.color) } as CSSProperties}>
            <svg className={s.arrow} width="11" height="14" viewBox="0 0 12 15" aria-hidden="true">
              <path d="M1 1 L1 12.2 L4.1 9.4 L6.3 14 L8.4 13 L6.2 8.5 L10.4 8.4 Z" fill="currentColor" stroke="rgba(0,0,0,.5)" strokeWidth="0.8" strokeLinejoin="round" />
            </svg>
            <span className={s.name}>{w.name}</span>
            <span className={s.what}>{w.mode === 'now' ? verb(w) : t('pasó hace poco')}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function verb(w: { kind: PresenceKind }): string {
  switch (presenceVerb({ kind: w.kind, state: 'working' })) {
    case 'Editando':
      return t('editando')
    case 'Leyendo':
      return t('leyendo')
    default:
      return t('aquí')
  }
}
