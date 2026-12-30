import { useEffect, useState, type FormEvent } from 'react'
import { ExternalLink, KeyRound, LoaderCircle } from 'lucide-react'
import { api } from '@/lib/api'
import { t } from '@/lib/i18n'
import { cx, errorText } from '../common/util'
import u from '../common/ui.module.css'
import s from './SetupWizard.module.css'

const DOWNLOAD = 'https://github.com/tashfeenahmed/freellmapi/releases/latest'

/**
 * FreeLLMAPI en el recuadro «¿No pagas ninguna suscripción?»: si está abierto en el equipo, se pega su clave única y
 * kywai la conecta a Hermes como un proveedor más (src/main/freeLlmApi.ts). La clave no se guarda en kywai.
 */
export function FreeLlmApiItem() {
  const [running, setRunning] = useState<boolean | null>(null)
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    let live = true
    api
      ?.freeLlmApiStatus()
      .then((r) => live && setRunning(r.running))
      .catch(() => live && setRunning(false))
    return () => {
      live = false
    }
  }, [])

  const connect = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    if (!api || !key.trim()) return
    setBusy(true)
    setNote(null)
    try {
      const r = await api.connectFreeLlmApi(key.trim())
      if (r.error === 'down') setNote({ ok: false, text: t('FreeLLMAPI no responde: ábrelo y vuelve a probar.') })
      else if (r.error === 'bad-key') setNote({ ok: false, text: t('Esa clave no vale: copia la clave única de la página «Keys» de FreeLLMAPI.') })
      else if (r.error === 'no-agents') setNote({ ok: false, text: t('Hermes no está instalado en este equipo.') })
      else {
        const parts = [
          r.connected.length ? t('Hermes conectado: FreeLLMAPI ya es uno de sus proveedores («freellmapi-kywai»). Elígelo con /model en el chat (o con «hermes model» en la terminal si aún no sale). Su modelo de siempre no cambia.') : '',
          ...r.failed.map((f) => t('{name} falló: {why}', { name: f.name, why: f.why }))
        ].filter(Boolean)
        setNote({ ok: r.connected.length > 0, text: parts.join(' ') })
        if (r.connected.length) setKey('')
      }
    } catch (err) {
      setNote({ ok: false, text: errorText(err) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <li>
      <span>
        <strong>FreeLLMAPI</strong>:{' '}
        {t('para coordinar gratis con muchos modelos: junta los planes gratis de decenas de proveedores (Google, Groq, Mistral, OpenRouter…) en una sola dirección y, cuando uno llega a su límite, salta solo al siguiente. Se instala aparte, pones en él tus claves gratis y aquí pegas su clave única para conectarlo a Hermes.')}
        {running === false && <> {t('Ahora no está abierto en este equipo.')}</>}
      </span>
      {running ? (
        <form className={s.keyForm} onSubmit={(e) => void connect(e)}>
          <KeyRound size={13} aria-hidden="true" className={s.keyIcon} />
          <input
            className={s.input}
            type="password"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            placeholder={t('Clave única de FreeLLMAPI')}
            aria-label={t('Clave única de FreeLLMAPI')}
            autoComplete="off"
          />
          <button type="submit" className={cx(u.btn, u.btnSm)} disabled={busy || !key.trim()}>
            {busy && <LoaderCircle size={13} className={u.spin} aria-hidden="true" />} {t('Conectar a Hermes')}
          </button>
        </form>
      ) : (
        <button type="button" className={cx(u.btn, u.btnSm, u.btnGhost)} onClick={() => void api?.openExternal(DOWNLOAD)}>
          <ExternalLink size={13} aria-hidden="true" /> {t('Descargar FreeLLMAPI')}
        </button>
      )}
      {note && <span className={cx(s.rowDetail, note.ok && s.okText)}>{note.text}</span>}
    </li>
  )
}
