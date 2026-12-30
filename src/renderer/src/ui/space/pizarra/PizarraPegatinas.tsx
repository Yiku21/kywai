// El panel de pegatinas y emoji de la pizarra (como el de Miro): buscador, pestañas y un clic para ponerlos.
import { useState } from 'react'
import { Search, Upload } from 'lucide-react'
import { t } from '@/lib/i18n'
import { cx } from '../../common/util'
import { PACKS_PEGATINAS, buscarEmojis, buscarPacks } from './pizarraEmojis'
import s from './PizarraSocial.module.css'

type Pestana = 'todo' | 'pegatinas' | 'emojis' | 'gif'

interface Props {
  /** Pone un emoji (pequeño) o una pegatina (grande y con borde) en el centro de lo que se ve. */
  alElegir: (emoji: string, tipo: 'emoji' | 'pegatina') => void
  /** Abre el selector de archivos para subir un GIF. */
  alSubirGif: () => void
}

export function PizarraPegatinas({ alElegir, alSubirGif }: Props) {
  const [pestana, setPestana] = useState<Pestana>('todo')
  const [q, setQ] = useState('')
  const packs = buscarPacks(q)
  const emojis = buscarEmojis(q)
  const total = packs.length + emojis.length
  const pestanas: Array<{ id: Pestana; texto: string }> = [
    { id: 'todo', texto: t('Todo') },
    { id: 'pegatinas', texto: t('Pegatinas') },
    { id: 'emojis', texto: t('Emojis') },
    { id: 'gif', texto: t('GIF') }
  ]
  const verPacks = pestana === 'todo' || pestana === 'pegatinas'
  const verEmojis = pestana === 'todo' || pestana === 'emojis'
  return (
    <div className={s.panelPeg} role="dialog" aria-label={t('Pegatinas')} onPointerDown={(e) => e.stopPropagation()} onContextMenu={(e) => e.preventDefault()}>
      <label className={s.buscador}>
        <Search size={15} aria-hidden="true" />
        <input
          value={q}
          placeholder={t('Buscar pegatinas y emoji')}
          autoFocus
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.stopPropagation()}
          aria-label={t('Buscar pegatinas y emoji')}
        />
      </label>
      <div className={s.pestanas} role="tablist">
        {pestanas.map((p) => (
          <button key={p.id} type="button" role="tab" aria-selected={pestana === p.id} className={cx(s.pestana, pestana === p.id && s.pestanaOn)} onClick={() => setPestana(p.id)}>
            {p.texto}
          </button>
        ))}
      </div>
      <div className={s.panelCuerpo}>
        {pestana === 'gif' ? (
          <div className={s.gif}>
            <p>{t('Sube un GIF desde tu equipo, o pégalo con Ctrl+V. La búsqueda de GIF en internet no está disponible.')}</p>
            <button type="button" className={s.botonGif} onClick={alSubirGif}>
              <Upload size={15} aria-hidden="true" /> {t('Subir un GIF')}
            </button>
          </div>
        ) : total === 0 ? (
          <p className={s.vacio}>{t('Sin resultados')}</p>
        ) : (
          <>
            {verPacks && packs.length > 0 && (
              <section>
                <h3 className={s.titulo}>{t('Pegatinas')}</h3>
                <div className={s.packs}>
                  {packs.slice(0, pestana === 'todo' ? 2 : PACKS_PEGATINAS.length).map((p) => (
                    <div key={p.id} className={s.pack}>
                      <strong>{t(p.nombre)}</strong>
                      <div className={s.packLista}>
                        {p.lista.map((e) => (
                          <button key={e} type="button" className={s.pegatina} onClick={() => alElegir(e, 'pegatina')} aria-label={e}>
                            {e}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
            {verEmojis &&
              emojis.slice(0, pestana === 'todo' && !q ? 1 : emojis.length).map((g) => (
                <section key={g.grupo}>
                  <h3 className={s.titulo}>{pestana === 'todo' ? t('Emojis') : t(g.grupo)}</h3>
                  <div className={s.rejillaEmoji}>
                    {g.lista.map((x) => (
                      <button key={x.e} type="button" className={s.pegatina} onClick={() => alElegir(x.e, 'emoji')} aria-label={x.e} title={x.k.split(' ')[0]}>
                        {x.e}
                      </button>
                    ))}
                  </div>
                </section>
              ))}
          </>
        )}
      </div>
    </div>
  )
}
