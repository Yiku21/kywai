import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Dices, Sparkles, X } from 'lucide-react'
import type { AgentConfig } from '@shared/types'
import { FIGURE_TEXTURES, figureOf, type AgentFigure, type FigureTexture, type ObjetoAcabado } from '@shared/agentFigure'
import { api } from '@/lib/api'
import { PlushAvatar } from '@/lib/PlushAvatar'
import { ObjectAvatar } from '@/lib/ObjectAvatar'
import { ACABADOS, OBJETOS, OBJETO_NOMBRE, objetoColor, objetoFor } from '@/lib/objetos'
import { useAgentSkin } from '@/scene/agentSkin'
import { useEscape } from '../common/hooks'
import { cx, errorText } from '../common/util'
import u from '../common/ui.module.css'
import r from '../header/RemoteAccess.module.css'
import s from './PlushFinishDialog.module.css'
import { t } from '@/lib/i18n'

/** Los acabados con su nombre en el selector. */
const FINISH_LABEL: Record<FigureTexture, string> = {
  liso: t('Liso'),
  gominola: t('Gominola'),
  lunares: t('Lunares'),
  rayas: t('Rayas'),
  corazones: t('Corazones'),
  burbujas: t('Burbujas'),
  purpurina: t('Purpurina'),
  estrellitas: t('Estrellitas'),
  confeti: t('Confeti'),
  degradado: t('Degradado'),
  holografico: t('Holográfico'),
  perla: t('Perla'),
  galaxia: t('Galaxia'),
  neon: t('Neón'),
  metalizado: t('Metalizado'),
  cristal: t('Cristal'),
  terciopelo: t('Terciopelo'),
  espiral: t('Espiral'),
  desenfoque: t('Desenfoque')
}

/** Lo que se puede ver en la vista previa (las mismas poses del espacio 2D). */
const PREVIEW: [string, string][] = [
  ['reposo', t('Reposo')],
  ['trabaja', t('Trabaja')],
  ['piensa', t('Piensa')],
  ['te-necesita', t('Te necesita')],
  ['celebra', t('Celebra')],
  ['duerme', t('Duerme')]
]

/**
 * Acabado del peluche de un agente (1.26.4). El peluche es el aspecto de todos y no se cambia; lo único que se elige
 * es el acabado que lleva encima (galaxia, neón, purpurina…). Se guarda en su ficha (AgentFigure.texture) y se ve en
 * el chat, las fichas, el espacio 2D y el 3D.
 */
export function PlushFinishDialog({ agent, onClose }: { agent: AgentConfig; onClose: () => void }) {
  const skin = useAgentSkin((st) => st.skin)
  return skin === 'objetos' ? <ObjetoDialog agent={agent} onClose={onClose} /> : <PlushFinish agent={agent} onClose={onClose} />
}

function PlushFinish({ agent, onClose }: { agent: AgentConfig; onClose: () => void }) {
  useEscape(true, onClose)
  const [finish, setFinish] = useState<FigureTexture>(agent.figure?.texture ?? 'liso')
  const [pose, setPose] = useState('reposo')
  const [auto, setAuto] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  // La vista previa pasa sola por las poses hasta que se toca una.
  useEffect(() => {
    if (!auto) return
    const id = window.setInterval(() => setPose((p) => PREVIEW[(PREVIEW.findIndex((x) => x[0] === p) + 1) % PREVIEW.length][0]), 2600)
    return () => window.clearInterval(id)
  }, [auto])

  const save = async (): Promise<void> => {
    if (!api) return
    setSaving(true)
    setError(null)
    try {
      const { texture: _old, character: _own, ...rest } = agent.figure ?? figureOf(agent)
      await api.setAgentFigure(agent.id, finish === 'liso' ? (agent.figure ? rest : null) : { ...rest, texture: finish })
      onClose()
    } catch (e) {
      setError(errorText(e))
    } finally {
      setSaving(false)
    }
  }

  return createPortal(
    <div className={r.backdrop} role="dialog" aria-modal="true" aria-labelledby="finish-title" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={cx(r.dialog, s.dialog)}>
        <header className={r.head}>
          <Sparkles size={20} aria-hidden="true" className={r.headIcon} />
          <div>
            <h2 id="finish-title" className={r.title}>
              {t('Acabado de {name}', { name: agent.name })}
            </h2>
            <p className={r.subtitle}>{t('Su peluche lleva este acabado en el chat, las fichas y los espacios 2D y 3D. Gratis y al instante.')}</p>
          </div>
          <button type="button" className={cx(u.iconBtn, r.close)} aria-label={t('Cerrar')} onClick={onClose}>
            <X size={18} />
          </button>
        </header>

        <div className={s.body}>
          <div className={s.stage}>
            <div className={s.big} style={{ ['--look' as string]: agent.color }}>
              <PlushAvatar agent={agent} finish={finish} pose={pose} size={200} pokeable />
            </div>
            <div className={s.poses} role="group" aria-label={t('Lo que hace')}>
              {PREVIEW.map(([id, label]) => (
                <button key={id} type="button" className={cx(s.chip, pose === id && s.chipOn)} aria-pressed={pose === id} onClick={() => (setAuto(false), setPose(id))}>
                  {label}
                </button>
              ))}
            </div>
          </div>

          <section className={s.parts}>
            <fieldset className={s.group}>
              <legend className={s.legend}>{t('Acabado')}</legend>
              <div className={s.shapes}>
                {FIGURE_TEXTURES.map((x) => {
                  const on = finish === x
                  return (
                    <button key={x} type="button" className={cx(s.shape, on && s.shapeOn)} aria-pressed={on} onClick={() => setFinish(x)}>
                      <PlushAvatar agent={agent} finish={x} size={52} calm />
                      <span>{FINISH_LABEL[x]}</span>
                    </button>
                  )
                })}
              </div>
            </fieldset>
          </section>
        </div>

        {error && <p className={s.error}>{error}</p>}

        <footer className={s.foot}>
          <button type="button" className={cx(u.btn, u.btnGhost)} onClick={() => setFinish(FIGURE_TEXTURES[1 + Math.floor(Math.random() * (FIGURE_TEXTURES.length - 1))])}>
            <Dices size={15} aria-hidden="true" />
            {t('Sorpréndeme')}
          </button>
          <span className={s.grow} />
          <button type="button" className={cx(u.btn, u.btnPrimary)} disabled={saving} onClick={() => void save()}>
            {t('Guardar')}
          </button>
        </footer>
      </div>
    </div>,
    document.body
  )
}

/** Colores de la paleta del objeto (además del color del agente y uno a elegir). */
const OBJETO_COLORES = ['#e5534b', '#f08c3a', '#f2c744', '#7cc142', '#2fb67c', '#2bb3c0', '#3b82f6', '#6366f1', '#9b6cf0', '#e85aa6', '#8a6a52', '#6b7280', '#e9e7e1', '#26282b']

const ACABADO_LABEL: Record<ObjetoAcabado, () => string> = { liso: () => t('Liso'), afelpado: () => t('Afelpado'), cristal: () => t('Cristal') }

/**
 * Con el aspecto «Objetos» (13 dic 2026: «aquí es donde deberías poder elegir la forma y color de cada uno»): el
 * objeto de cada agente, su color y su acabado. Se guarda en su ficha (AgentFigure.objeto, color y objetoAcabado) y se
 * ve en el chat, las fichas, el 2D y el 3D.
 */
function ObjetoDialog({ agent, onClose }: { agent: AgentConfig; onClose: () => void }) {
  useEscape(true, onClose)
  const [objeto, setObjeto] = useState(objetoFor(agent).id)
  const [color, setColor] = useState(objetoColor(agent))
  const [acabado, setAcabado] = useState<ObjetoAcabado | undefined>(agent.figure?.objetoAcabado)
  const [pose, setPose] = useState('reposo')
  const [auto, setAuto] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const ids = Object.keys(OBJETOS).sort((a, b) => (OBJETO_NOMBRE[a] ?? a).localeCompare(OBJETO_NOMBRE[b] ?? b))
  const colores = [...new Set([objetoColor({ name: agent.name, color: agent.color }).toLowerCase(), ...OBJETO_COLORES])]

  useEffect(() => {
    if (!auto) return
    const id = window.setInterval(() => setPose((p) => PREVIEW[(PREVIEW.findIndex((x) => x[0] === p) + 1) % PREVIEW.length][0]), 2600)
    return () => window.clearInterval(id)
  }, [auto])

  const save = async (): Promise<void> => {
    if (!api) return
    setSaving(true)
    setError(null)
    try {
      const { objeto: _o, objetoAcabado: _a, color: _c, ...rest } = agent.figure ?? { shape: figureOf(agent).shape }
      const next: AgentFigure = { ...rest }
      if (objeto !== objetoFor({ ...agent, figure: undefined }).id) next.objeto = objeto
      if (color.toLowerCase() !== (agent.color ?? '').toLowerCase()) next.color = color.toLowerCase()
      if (acabado) next.objetoAcabado = acabado
      await api.setAgentFigure(agent.id, next)
      onClose()
    } catch (e) {
      setError(errorText(e))
    } finally {
      setSaving(false)
    }
  }

  return createPortal(
    <div className={r.backdrop} role="dialog" aria-modal="true" aria-labelledby="finish-title" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={cx(r.dialog, s.dialog)}>
        <header className={r.head}>
          <Sparkles size={20} aria-hidden="true" className={r.headIcon} />
          <div>
            <h2 id="finish-title" className={r.title}>
              {t('Aspecto de {name}', { name: agent.name })}
            </h2>
            <p className={r.subtitle}>{t('Elige su objeto, su color y su acabado. Se ve en el chat, las fichas y los espacios 2D y 3D.')}</p>
          </div>
          <button type="button" className={cx(u.iconBtn, r.close)} aria-label={t('Cerrar')} onClick={onClose}>
            <X size={18} />
          </button>
        </header>

        <div className={s.body}>
          <div className={s.stage}>
            <div className={s.big} style={{ ['--look' as string]: color }}>
              <ObjectAvatar agent={agent} objeto={objeto} color={color} acabado={acabado} pose={pose} size={200} pokeable />
            </div>
            <div className={s.poses} role="group" aria-label={t('Lo que hace')}>
              {PREVIEW.map(([id, label]) => (
                <button key={id} type="button" className={cx(s.chip, pose === id && s.chipOn)} aria-pressed={pose === id} onClick={() => (setAuto(false), setPose(id))}>
                  {label}
                </button>
              ))}
            </div>
          </div>

          <section className={cx(s.parts, s.scroll)}>
            <fieldset className={s.group}>
              <legend className={s.legend}>{t('Objeto')}</legend>
              <div className={s.shapes}>
                {ids.map((id) => {
                  const on = objeto === id
                  return (
                    <button key={id} type="button" className={cx(s.shape, on && s.shapeOn)} aria-pressed={on} onClick={() => setObjeto(id)}>
                      <ObjectAvatar agent={agent} objeto={id} color={color} acabado="liso" size={44} calm />
                      <span>{t(OBJETO_NOMBRE[id] ?? id)}</span>
                    </button>
                  )
                })}
              </div>
            </fieldset>

            <fieldset className={s.group}>
              <legend className={s.legend}>{t('Color')}</legend>
              <div className={s.colors}>
                {colores.map((c) => {
                  const on = color.toLowerCase() === c
                  return (
                    <button key={c} type="button" className={cx(s.swatch, on && s.swatchOn)} style={{ background: c }} aria-pressed={on} aria-label={c} title={c} onClick={() => setColor(c)} />
                  )
                })}
                <label className={s.swatchPick} title={t('Otro color')}>
                  <input type="color" value={color} aria-label={t('Otro color')} onChange={(e) => setColor(e.currentTarget.value)} />
                </label>
              </div>
            </fieldset>

            <fieldset className={s.group}>
              <legend className={s.legend}>{t('Acabado')}</legend>
              <div className={s.poses}>
                <button type="button" className={cx(s.chip, !acabado && s.chipOn)} aria-pressed={!acabado} onClick={() => setAcabado(undefined)}>
                  {t('Como en Ajustes')}
                </button>
                {ACABADOS.map((a) => (
                  <button key={a} type="button" className={cx(s.chip, acabado === a && s.chipOn)} aria-pressed={acabado === a} onClick={() => setAcabado(a)}>
                    {ACABADO_LABEL[a]()}
                  </button>
                ))}
              </div>
            </fieldset>
          </section>
        </div>

        {error && <p className={s.error}>{error}</p>}

        <footer className={s.foot}>
          <button
            type="button"
            className={cx(u.btn, u.btnGhost)}
            onClick={() => {
              setObjeto(ids[Math.floor(Math.random() * ids.length)]!)
              setColor(OBJETO_COLORES[Math.floor(Math.random() * OBJETO_COLORES.length)]!)
            }}
          >
            <Dices size={15} aria-hidden="true" />
            {t('Sorpréndeme')}
          </button>
          <span className={s.grow} />
          <button type="button" className={cx(u.btn, u.btnPrimary)} disabled={saving} onClick={() => void save()}>
            {t('Guardar')}
          </button>
        </footer>
      </div>
    </div>,
    document.body
  )
}
