// «Compartir en el chat» (clic derecho sobre un archivo, una imagen o una tarjeta): elige a qué chat lo llevas.
// A una conversación de kywai lo deja en el cuadro de escribir (tú lo envías); a un amigo se lo manda.
import { useEffect, useMemo, useState } from 'react'
import { LoaderCircle, MessageSquare, Send, X } from 'lucide-react'
import { FRIEND_TEXT_MAX, type FriendPerson } from '@shared/friends'
import type { ConversationSummary } from '@shared/types'
import type { PizarraItem } from '@shared/pizarraItems'
import { api } from '@/lib/api'
import { blobatar } from '@/lib/blobatar/blob'
import { animarCara } from '@/lib/caraViva'
import { uploadFriendFile } from '@/lib/friendUpload'
import { t } from '@/lib/i18n'
import { useCowork } from '@/store/cowork'
import { useComposer } from '../../left/composerStore'
import { cx, errorText } from '../../common/util'
import { esArchivo, textoPlano } from './pizarraExportTexto'
import s from './PizarraPlantillas.module.css'
import { CaraSvg } from '@/lib/CaraSvg'

type Destino =
  | { tipo: 'conv'; projectId: string; id: string; titulo: string; actual: boolean }
  | { tipo: 'amigo'; clave: string; nombre: string }

interface Props {
  item: PizarraItem
  /** El archivo del objeto (se pide al servidor de la pizarra cuando hace falta). */
  obtenerArchivo: () => Promise<File>
  alAviso: (texto: string) => void
  alCerrar: () => void
}

function Cara({ clave }: { clave: string }) {
  const svg = useMemo(() => animarCara(blobatar(clave, { background: 'circle', title: '' })), [clave])
  return <CaraSvg className={s.cara} svg={svg} />
}

export function PizarraCompartirChat({ item, obtenerArchivo, alAviso, alCerrar }: Props) {
  const proyecto = useCowork((c) => c.live.project)
  const conversacion = useCowork((c) => c.live.conversation)
  const [convs, setConvs] = useState<ConversationSummary[]>([])
  const [amigos, setAmigos] = useState<FriendPerson[]>([])
  const [cargando, setCargando] = useState(true)
  const [destino, setDestino] = useState<Destino | null>(null)
  const [mensaje, setMensaje] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const archivo = esArchivo(item.kind)
  const nombre = typeof item.data.nombre === 'string' && item.data.nombre ? item.data.nombre : t('Archivo')
  const vista = archivo ? nombre : textoPlano(item).slice(0, 140)

  useEffect(() => {
    const fn = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        alCerrar()
      }
    }
    window.addEventListener('keydown', fn, true)
    return () => window.removeEventListener('keydown', fn, true)
  }, [alCerrar])

  useEffect(() => {
    let vivo = true
    ;(async () => {
      const a = api
      try {
        const [c, f] = await Promise.all([a?.recentConversations?.(12) ?? Promise.resolve([]), a?.friendsState?.().catch(() => null) ?? Promise.resolve(null)])
        if (!vivo) return
        setConvs(c)
        setAmigos((f?.amigos ?? []).filter((p) => !p.soporte))
      } finally {
        if (vivo) setCargando(false)
      }
    })()
    return () => {
      vivo = false
    }
  }, [])

  const actual: Destino | null = proyecto && conversacion ? { tipo: 'conv', projectId: proyecto.id, id: conversacion.id, titulo: conversacion.title || t('Conversación'), actual: true } : null
  const otras = convs.filter((c) => !(proyecto && conversacion && c.projectId === proyecto.id && c.id === conversacion.id) && c.messageCount > 0)
  const mismo = (d: Destino): boolean => !!destino && destino.tipo === d.tipo && (d.tipo === 'conv' ? destino.tipo === 'conv' && destino.id === d.id : destino.tipo === 'amigo' && destino.clave === d.clave)

  const enviar = async (): Promise<void> => {
    if (!destino || !api) return
    setOcupado(true)
    setError(null)
    try {
      if (destino.tipo === 'amigo') {
        if (archivo) await uploadFriendFile(destino.clave, await obtenerArchivo(), mensaje.trim())
        else await api.friendsSend(destino.clave, [mensaje.trim(), textoPlano(item)].filter(Boolean).join('\n\n').slice(0, FRIEND_TEXT_MAX))
        alAviso(t('Enviado a {name}.', { name: destino.nombre }))
      } else {
        if (!destino.actual) useCowork.getState().loadProjectState(await api.openConversation(destino.projectId, destino.id))
        const c = useComposer.getState()
        if (archivo) {
          const f = await obtenerArchivo()
          c.addFiles([await api.savePastedFile(f.name || nombre, new Uint8Array(await f.arrayBuffer()))])
        }
        const nuevo = [mensaje.trim(), archivo ? '' : textoPlano(item)].filter(Boolean).join('\n\n')
        if (nuevo) c.setText(c.text.trim() ? `${c.text.trimEnd()}\n\n${nuevo}` : nuevo)
        c.requestFocus()
        alAviso(t('Lo tienes en el cuadro del chat «{title}»: escribe lo que quieras y envíalo.', { title: destino.titulo }))
      }
      alCerrar()
    } catch (e) {
      setError(errorText(e) || t('No se pudo compartir. Inténtalo de nuevo.'))
    } finally {
      setOcupado(false)
    }
  }

  const fila = (d: Destino, icono: React.ReactNode, titulo: string, sub?: string): React.ReactNode => (
    <label key={d.tipo === 'conv' ? 'c' + d.id : 'a' + d.clave} className={cx(s.destino, mismo(d) && s.destinoOn)}>
      <input type="radio" name="destino-chat" checked={mismo(d)} onChange={() => setDestino(d)} />
      {icono}
      <span className={s.destinoTexto}>
        <strong>{titulo}</strong>
        {sub && <small>{sub}</small>}
      </span>
    </label>
  )

  return (
    <div className={s.fondo} onPointerDown={(e) => e.target === e.currentTarget && alCerrar()}>
      <div className={s.cajaChat} role="dialog" aria-modal="true" aria-label={t('Compartir en el chat')} onPointerDown={(e) => e.stopPropagation()} onContextMenu={(e) => e.preventDefault()}>
        <div className={s.cabecera}>
          <Send size={18} aria-hidden="true" />
          <h2 className={s.titulo} style={{ margin: 0, flex: 1, fontSize: 17 }}>{t('Compartir en el chat')}</h2>
          <button type="button" className={s.cerrar} onClick={alCerrar} aria-label={t('Cerrar')} title={t('Cerrar')}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <p className={s.vistaChat}>{vista || t('Tarjeta')}</p>
        <div className={s.listaDestinos}>
          {cargando && (
            <p className={s.vacio}>
              <LoaderCircle size={15} aria-hidden="true" /> {t('Cargando…')}
            </p>
          )}
          {actual && (
            <section>
              <h3 className={s.catTitulo}>{t('Esta conversación')}</h3>
              {fila(actual, <MessageSquare size={16} aria-hidden="true" />, actual.titulo, t('Se queda en el cuadro de escribir'))}
            </section>
          )}
          {otras.length > 0 && (
            <section>
              <h3 className={s.catTitulo}>{t('Otras conversaciones')}</h3>
              {otras.map((c) => fila({ tipo: 'conv', projectId: c.projectId, id: c.id, titulo: c.title || t('Conversación'), actual: false }, <MessageSquare size={16} aria-hidden="true" />, c.title || t('Conversación')))}
            </section>
          )}
          <section>
            <h3 className={s.catTitulo}>{t('Colaboradores')}</h3>
            {!cargando && amigos.length === 0 && <p className={s.vacio}>{t('Todavía no tienes colaboradores en kywai. Añade a alguien en Colaboradores para compartir.')}</p>}
            {amigos.map((p) => fila({ tipo: 'amigo', clave: p.clave, nombre: p.nombre || p.codigo }, <Cara clave={p.clave} />, p.nombre || p.codigo, p.nombre ? p.codigo : undefined))}
          </section>
        </div>
        <input className={s.mensajeChat} value={mensaje} maxLength={600} placeholder={t('Mensaje (opcional)')} aria-label={t('Mensaje (opcional)')} onChange={(e) => setMensaje(e.target.value)} />
        {error && <p className={s.errorChat} role="alert">{error}</p>}
        <button type="button" className={s.botonGuardar} disabled={!destino || ocupado} onClick={() => void enviar()}>
          {ocupado ? <LoaderCircle size={15} aria-hidden="true" /> : <Send size={15} aria-hidden="true" />}{' '}
          {destino?.tipo === 'amigo' ? t('Enviar a {name}', { name: destino.nombre }) : t('Poner en el chat')}
        </button>
      </div>
    </div>
  )
}
