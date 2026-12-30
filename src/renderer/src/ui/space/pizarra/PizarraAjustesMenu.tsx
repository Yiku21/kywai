// Los ajustes de la pizarra (menú del engranaje): lo que ve todo el mundo (fondo, retícula, imán) se guarda en
// el documento y lo cambia quien puede escribir; lo personal (la rueda, los cursores) es de cada uno.
import { cx } from '../../common/util'
import { t } from '@/lib/i18n'
import { PIZARRA_FONDOS, PIZARRA_RETICULA_TAMS, type PizarraAjustes } from '@shared/pizarraItems'
import type { PizarraPrefs } from './pizarraUtil'
import s from './PizarraView.module.css'

interface Props {
  ajustes: PizarraAjustes
  prefs: PizarraPrefs
  /** Quien solo puede ver no cambia lo de todos, pero sí lo suyo. */
  soloLectura: boolean
  alAjustes: (a: Partial<PizarraAjustes>) => void
  alPrefs: (p: Partial<PizarraPrefs>) => void
}

function Interruptor({ activo, texto, desactivado, alCambiar }: { activo: boolean; texto: string; desactivado?: boolean; alCambiar: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={activo} disabled={desactivado} className={s.interruptor} onClick={alCambiar}>
      <span>{texto}</span>
      <span className={cx(s.pastilla, activo && s.pastillaOn)} aria-hidden="true" />
    </button>
  )
}

function Segmentos<T extends string | number>({ valor, opciones, desactivado, alElegir }: { valor: T; opciones: Array<{ v: T; texto: string }>; desactivado?: boolean; alElegir: (v: T) => void }) {
  return (
    <div className={s.seg} role="group">
      {opciones.map((o) => (
        <button key={String(o.v)} type="button" disabled={desactivado} className={cx(s.segBtn, valor === o.v && s.segOn)} aria-pressed={valor === o.v} onClick={() => alElegir(o.v)}>
          {o.texto}
        </button>
      ))}
    </div>
  )
}

export function PizarraAjustesMenu({ ajustes, prefs, soloLectura, alAjustes, alPrefs }: Props) {
  const personalizado = !!ajustes.fondo && !PIZARRA_FONDOS.some((f) => f.color === ajustes.fondo)
  return (
    <div className={cx(s.menu, s.menuAncho)} role="dialog" aria-label={t('Ajustes de la pizarra')}>
      <div className={s.menuLabel}>{t('Fondo')}</div>
      <div className={s.fondos}>
        {PIZARRA_FONDOS.map((f) => (
          <button
            key={f.color || 'def'}
            type="button"
            disabled={soloLectura}
            className={cx(s.fondo, ajustes.fondo === f.color && s.fondoOn, !f.color && s.fondoDef)}
            style={f.color ? { background: f.color } : undefined}
            title={t(f.nombre)}
            aria-label={t(f.nombre)}
            aria-pressed={ajustes.fondo === f.color}
            onClick={() => alAjustes({ fondo: f.color })}
          />
        ))}
        <label className={cx(s.fondo, s.fondoOtro, personalizado && s.fondoOn)} title={t('Otro color')}>
          <input type="color" disabled={soloLectura} value={/^#[0-9a-f]{6}$/i.test(ajustes.fondo) ? ajustes.fondo : '#ffffff'} onChange={(e) => alAjustes({ fondo: e.target.value })} aria-label={t('Otro color')} />
        </label>
      </div>

      <div className={s.menuSep} />
      <div className={s.menuLabel}>{t('Retícula')}</div>
      <div className={s.filaMenu}>
        <Segmentos
          valor={ajustes.reticulas ? ajustes.reticulaEstilo : 'ninguna'}
          desactivado={soloLectura}
          opciones={[{ v: 'ninguna', texto: t('Ninguna') }, { v: 'puntos', texto: t('Puntos') }, { v: 'lineas', texto: t('Líneas') }]}
          alElegir={(v) => (v === 'ninguna' ? alAjustes({ reticulas: false }) : alAjustes({ reticulas: true, reticulaEstilo: v }))}
        />
      </div>
      {ajustes.reticulas && (
        <div className={s.filaMenu}>
          <span className={s.filaEtiqueta}>{t('Tamaño')}</span>
          <Segmentos
            valor={ajustes.reticulaTam}
            desactivado={soloLectura}
            opciones={PIZARRA_RETICULA_TAMS.map((n) => ({ v: n, texto: String(n) }))}
            alElegir={(v) => alAjustes({ reticulaTam: v })}
          />
        </div>
      )}
      <Interruptor activo={ajustes.imantar} desactivado={soloLectura} texto={t('Imantar a la retícula')} alCambiar={() => alAjustes({ imantar: !ajustes.imantar, ...(!ajustes.imantar && !ajustes.reticulas ? { reticulas: true } : {}) })} />

      <div className={s.menuSep} />
      <div className={s.menuLabel}>{t('Mi vista (solo para ti)')}</div>
      <div className={s.filaMenu}>
        <span className={s.filaEtiqueta}>{t('La rueda del ratón')}</span>
        <Segmentos valor={prefs.rueda} opciones={[{ v: 'auto', texto: t('Auto') }, { v: 'pan', texto: t('Mueve') }, { v: 'zoom', texto: t('Acerca') }]} alElegir={(v) => alPrefs({ rueda: v })} />
      </div>
      <Interruptor activo={prefs.cursores} texto={t('Ver los cursores de los demás')} alCambiar={() => alPrefs({ cursores: !prefs.cursores })} />
      {soloLectura && <p className={s.menuNota}>{t('Con permiso de solo ver no puedes cambiar el fondo ni la retícula.')}</p>}
    </div>
  )
}
