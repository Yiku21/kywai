// Permisos de los agentes: en Ajustes → Agentes y en el menú de la rueda ⚙ (que está siempre a mano, por eso va aparte).
import { useState } from 'react'
import type { AgentAccess } from '@shared/types'
import { api } from '@/lib/api'
import { t } from '@/lib/i18n'
import { useCowork } from '@/store/cowork'
import { errorText } from '../common/util'
import { FullAccessDialog } from './FullAccessDialog'
import s from './SettingsDialog.module.css'

/** Permisos de los agentes (también en el menú de la rueda ⚙). Subir a «Acceso completo» pide confirmarlo; bajar, no. */
export function AccessSelect({ className, onError }: { className?: string; onError?: (msg: string) => void }) {
  const access = useCowork((st) => st.config.agentAccess)
  const live = useCowork((st) => st.mode === 'live') && !!api
  const [asking, setAsking] = useState(false)
  const save = (next: AgentAccess): void => void api?.setAgentAccess(next).catch((err) => onError?.(errorText(err)))
  return (
    <>
      <select
        className={className ?? s.select}
        value={access}
        disabled={!live}
        title={!live ? t('No disponible en modo demo') : undefined}
        aria-label={t('Permisos de los agentes')}
        onChange={(e) => {
          const next = e.currentTarget.value as AgentAccess
          if (next === 'full') setAsking(true)
          else save(next)
        }}
      >
        <option value="full">{t('Acceso completo')}</option>
        <option value="ask">{t('Preguntarme antes')}</option>
        <option value="project">{t('Solo el proyecto')}</option>
      </select>
      {asking && (
        <FullAccessDialog
          onClose={() => setAsking(false)}
          onConfirm={() => {
            setAsking(false)
            save('full')
          }}
        />
      )}
    </>
  )
}
