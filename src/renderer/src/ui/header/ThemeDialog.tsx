import type { ReactNode } from 'react'
import { Check, Monitor, Moon, Sun } from 'lucide-react'
import { APARIENCIAS, ESPACIOS, aparienciaLabel, espacioDe, esOscuro, setApariencia, setTheme, temaEfectivo, useApariencia, useTheme, type Apariencia, type ThemeId, type ThemeInfo } from '@/lib/theme'
import { cx } from '../common/util'
import s from './ThemeDialog.module.css'
import { t } from '@/lib/i18n'
import { useAgentSkin, type AgentSkin } from '@/scene/agentSkin'
import { PlushFelt } from '@/lib/PlushAvatar'
import { ObjectAvatar } from '@/lib/ObjectAvatar'
import { ACABADOS, useObjetoAcabado, type ObjetoAcabado } from '@/lib/objetos'

const ICONO: Record<Apariencia, typeof Sun> = { auto: Monitor, claro: Sun, oscuro: Moon }

/**
 * El aspecto (Ajustes → General), desde el 7 dic 2026 solo dos cosas: la apariencia (Automática como el sistema, Clara
 * u Oscura) y el espacio 3D (Oficina o Ciudad digital). La Oficina es de día con la apariencia clara y de noche con la
 * oscura.
 */
export function ThemeGrid() {
  const theme = useTheme()
  const ap = useApariencia()
  const oscuro = esOscuro(ap)
  const espacio = espacioDe(theme)
  return (
    <div className={s.groups}>
      <section className={s.group}>
        <h3 className={s.groupTitle}>
          {t('Apariencia')} <span className={s.groupHint}>{t('Automática sigue el modo claro u oscuro de tu equipo')}</span>
        </h3>
        <div className={s.aps} role="radiogroup" aria-label={t('Apariencia')}>
          {APARIENCIAS.map((a) => {
            const Icono = ICONO[a]
            return (
              <button key={a} type="button" role="radio" aria-checked={ap === a} className={cx(s.ap, ap === a && s.apOn)} onClick={() => setApariencia(a)}>
                <Icono size={16} aria-hidden="true" />
                {aparienciaLabel(a)}
              </button>
            )
          })}
        </div>
      </section>
      <Group title={t('Espacio 3D')} hint={t('Dónde trabaja tu equipo de agentes')}>
        {ESPACIOS.map((th) => (
          <Card key={th.id} info={th} preview={temaEfectivo(th.id, oscuro)} on={espacio === th.id} onPick={() => setTheme(th.id)} />
        ))}
      </Group>
    </div>
  )
}

/** Los tres agentes de muestra de cada aspecto. */
const MUESTRA = [
  { key: 'claude', name: 'Claude', color: '#d97757' },
  { key: 'codex', name: 'Codex', color: '#4f7dd9' },
  { key: 'gemini', name: 'Gemini', color: '#8c6cf0' }
]

const ACABADO_LABEL: Record<ObjetoAcabado, () => string> = { liso: () => t('Liso'), afelpado: () => t('Afelpado'), cristal: () => t('Cristal') }

/**
 * Aspecto de los agentes (13 dic 2026): Peluche (el de fábrica) u Objetos (open-bot-avatar), y con Objetos su
 * acabado. Cambia el chat, las fichas, el 2D y el 3D a la vez. Va en su propio apartado de Ajustes → Apariencia (no
 * dentro del desplegable de Tema, donde el equipo no lo encontraba).
 */
export function AgentSkinGroup({ bare }: { bare?: boolean } = {}) {
  const skin = useAgentSkin((st) => st.skin)
  const setSkin = useAgentSkin((st) => st.setSkin)
  const acabado = useObjetoAcabado((st) => st.acabado)
  const setAcabado = useObjetoAcabado((st) => st.setAcabado)
  const opciones: Array<{ id: AgentSkin; name: string; hint: string }> = [
    { id: 'peluche', name: t('Peluche'), hint: t('Cabezas de robot de fieltro') },
    { id: 'objetos', name: t('Objetos'), hint: t('Objetos con ojos que cambian de cara según lo que hacen') }
  ]
  return (
    <section className={s.group}>
      {!bare && (
        <h3 className={s.groupTitle}>
          {t('Aspecto de los agentes')} <span className={s.groupHint}>{t('Cómo se ven en el chat, las fichas y el espacio')}</span>
        </h3>
      )}
      <div className={s.skins} role="radiogroup" aria-label={t('Aspecto de los agentes')}>
        {opciones.map((o) => (
          <button key={o.id} type="button" role="radio" aria-checked={skin === o.id} className={cx(s.card, skin === o.id && s.cardOn)} onClick={() => setSkin(o.id)}>
            <span className={s.skinPreview} aria-hidden="true">
              {MUESTRA.map((m) =>
                o.id === 'objetos' ? (
                  <ObjectAvatar key={m.key} pick={{ key: m.key }} agent={{ name: m.name, color: m.color }} size={52} />
                ) : (
                  <PlushFelt key={m.key} pick={{ key: m.key }} agent={{ name: m.name, color: m.color }} size={52} />
                )
              )}
            </span>
            <span className={s.cardText}>
              <span className={s.cardName}>{o.name}</span>
              <span className={s.cardHint} title={o.hint}>
                {o.hint}
              </span>
            </span>
            {skin === o.id && (
              <span className={s.check} aria-hidden="true">
                <Check size={14} />
              </span>
            )}
          </button>
        ))}
      </div>
      {skin === 'objetos' && (
        <div className={s.aps} role="radiogroup" aria-label={t('Acabado de los objetos')}>
          {ACABADOS.map((a) => (
            <button key={a} type="button" role="radio" aria-checked={acabado === a} className={cx(s.ap, acabado === a && s.apOn)} onClick={() => setAcabado(a)}>
              {ACABADO_LABEL[a]()}
            </button>
          ))}
        </div>
      )}
    </section>
  )
}

function Group({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <section className={s.group}>
      <h3 className={s.groupTitle}>
        {title} <span className={s.groupHint}>{hint}</span>
      </h3>
      <div className={s.grid} role="radiogroup" aria-label={title}>
        {children}
      </div>
    </section>
  )
}

function Card({ info, preview, on, onPick }: { info: ThemeInfo; preview: ThemeId; on: boolean; onPick: () => void }) {
  return (
    <button type="button" role="radio" aria-checked={on} className={cx(s.card, on && s.cardOn)} onClick={onPick}>
      <Preview id={preview} />
      <span className={s.cardText}>
        <span className={s.cardName}>{info.name}</span>
        <span className={s.cardHint} title={info.hint}>{info.hint}</span>
      </span>
      {on && (
        <span className={s.check} aria-hidden="true">
          <Check size={14} />
        </span>
      )}
    </button>
  )
}

/** Fotos reales del escenario 3D de cada tema (`assets/temas/<id>.webp`, 320×200), sacadas del modo Demo. */
const SHOTS: Record<string, string> = Object.fromEntries(
  Object.entries(import.meta.glob('../../assets/temas/*.webp', { eager: true, import: 'default' }) as Record<string, string>).map(([path, url]) => [
    path.slice(path.lastIndexOf('/') + 1, -'.webp'.length),
    url
  ])
)

/** Miniatura de cada tema: una foto de su escenario. */
function Preview({ id }: { id: ThemeId }) {
  return (
    <span className={s.preview} aria-hidden="true">
      <img className={s.pvShot} src={SHOTS[id]} alt="" loading="lazy" draggable={false} />
    </span>
  )
}
