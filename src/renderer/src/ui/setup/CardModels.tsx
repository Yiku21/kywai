import { useEffect, useId, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import type { AgentConfig, ModelChoice, ModelOption } from '@shared/types'
import { api } from '@/lib/api'
import { modelText } from '@/lib/agentModel'
import { HermesModelRow } from '../space/AgentModels'
import { ModelPicker } from './ConfigureAgent'
import { errorText } from '../common/util'
import { t } from '@/lib/i18n'
import m from '../space/AgentModels.module.css'
import s from './SetupWizard.module.css'

const NONE = '__none__'
type Tier = 'light' | 'standard' | 'strong'

/**
 * El modelo de un agente en su tarjeta de «Configurar agentes…»: enseña el de cada día y, al abrirlo, los tres niveles
 * (fácil, normal y difícil) a la vez. Guarda lo mismo que «Modelos según la dificultad» del panel del agente
 * (setAgentModels), así que un cambio en un sitio se ve en el otro.
 */
export function CardModels({ agent }: { agent: AgentConfig }) {
  const [options, setOptions] = useState<ModelOption[] | null>(null)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  const panelId = useId()
  const kywai = agent.provider === 'kywai'

  useEffect(() => {
    if (kywai) return
    let alive = true
    api?.listModelOptions(agent.id).then(
      (o) => alive && setOptions(o),
      () => alive && setOptions([])
    )
    return () => {
      alive = false
    }
  }, [agent.id, kywai])

  const current = agent.modelLabel || agent.model || t('El de su programa')
  // El Agente kywai usa el modelo que sirve kywai: la tarjeta solo lo enseña.
  if (kywai) return <p className={s.cardModelNote}>{t('Usa el modelo de kywai ({model}); desde aquí no se cambia.', { model: current })}</p>
  if (options === null) return <p className={s.cardModelNote}>{t('Comprobando…')}</p>

  // Los modelos actuales salen aunque ya no estén en la lista.
  const list: ModelOption[] = [...options]
  const ensure = (id: string | undefined, label: string | undefined): void => {
    if (id !== undefined && !list.some((o) => o.id === id)) list.push({ id, label: label || id || t('Auto') })
  }
  ensure(agent.model, agent.modelLabel)
  ensure(agent.lightModel, agent.lightModelLabel)
  ensure(agent.strongModel, agent.strongModelLabel)

  // Los programas de terminal no dan su lista: el modelo se escribe (o se dice que lo elige su cuenta).
  if (agent.provider === 'cli') {
    return (
      <div className={s.cardModels}>
        <ModelPicker agent={agent} />
      </div>
    )
  }
  // Hermes sin lista guardada: se elige entre los modelos de sus proveedores, como con «/model».
  if (agent.provider === 'hermes' && list.length <= 1) {
    return (
      <div className={s.cardModels}>
        <HermesModelRow agent={agent} />
      </div>
    )
  }

  // Uno o ningún modelo para elegir: se dice claro en vez de enseñar un desplegable vacío.
  if (list.length <= 1) {
    return (
      <p className={s.cardModelNote}>
        <strong className={s.cardModelName}>{list[0]?.label || current}</strong> · {t('Usa el modelo que tengas elegido en tu cuenta de {name}; desde aquí no se cambia.', { name: agent.name })}
      </p>
    )
  }

  const choice = (id: string): ModelChoice => ({ model: id, label: list.find((o) => o.id === id)?.label ?? id })

  async function save(tier: Tier, value: string): Promise<void> {
    const a = api
    if (!a || busy) return
    const light = tier === 'light' ? (value === NONE ? null : choice(value)) : agent.lightModel ? choice(agent.lightModel) : null
    const standard = tier === 'standard' ? choice(value) : choice(agent.model)
    const strong = tier === 'strong' ? (value === NONE ? null : choice(value)) : agent.strongModel ? choice(agent.strongModel) : null
    setBusy(true)
    setMsg(null)
    try {
      await a.setAgentModels({ agentId: agent.id, light, standard, strong })
      setMsg({ ok: true, text: t('Guardado. Se aplica a las próximas tareas.') })
    } catch (e) {
      setMsg({ ok: false, text: errorText(e) })
    } finally {
      setBusy(false)
    }
  }

  const row = (tier: Tier, title: string, hint: string, value: string, noneLabel?: string) => (
    <label className={`${m.row} ${s.cardModelRow}`}>
      <span className={m.rowText}>
        <span className={m.title}>{title}</span>
        <span className={m.hint}>{hint}</span>
      </span>
      <select className={m.select} value={value} disabled={busy} onChange={(e) => void save(tier, e.target.value)}>
        {noneLabel && <option value={NONE}>{noneLabel}</option>}
        {list.map((o) => (
          <option key={o.id || 'auto'} value={o.id}>
            {modelText(o)}
          </option>
        ))}
      </select>
    </label>
  )

  return (
    <div className={s.cardModels}>
      <button
        ref={toggle}
        type="button"
        className={open ? `${s.cardModelToggle} ${s.cardModelOpen}` : s.cardModelToggle}
        aria-expanded={open}
        aria-controls={panelId}
        title={t('Modelos según la dificultad')}
        onClick={() => setOpen((o) => !o)}
      >
        <span className={s.cardModelLabel}>{t('Modelo')}</span>
        <span className={s.cardModelName}>{current}</span>
        <ChevronDown size={14} aria-hidden="true" className={s.cardModelChevron} />
      </button>
      {open && (
        <div
          id={panelId}
          className={s.cardModelPanel}
          role="group"
          aria-label={t('Modelos según la dificultad')}
          onKeyDown={(e) => {
            if (e.key !== 'Escape') return
            e.stopPropagation()
            setOpen(false)
            toggle.current?.focus()
          }}
        >
          {row('light', t('Fácil'), t('Becarios y tareas sencillas'), agent.lightModel ?? NONE, t('Sin becario (usa el habitual)'))}
          {row('standard', t('Normal'), t('El modelo de cada día'), agent.model)}
          {row('strong', t('Difícil'), t('Problemas complejos'), agent.strongModel ?? NONE, t('Igual que el habitual'))}
          {msg && (
            <p className={msg.ok ? m.ok : m.error} role="status">
              {msg.text}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
