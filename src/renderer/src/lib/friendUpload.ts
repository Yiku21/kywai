// Subir un archivo al chat de un amigo (kywai Cloud): lo manda el servidor de kywai al portal, que es quien lo guarda.
// Lo usan el chat de Amigos y «Compartir en el chat» de kywai Colab.
import { friendFileUrl, type FriendMessage } from '@shared/friends'
import { t } from '@/lib/i18n'

/** Sube un archivo a un amigo (con un texto opcional) y avisa del progreso de 0 a 1. */
export function uploadFriendFile(code: string, file: File, text: string, onProgress: (part: number) => void = () => undefined): Promise<FriendMessage> {
  return new Promise((resolve, reject) => {
    const query = new URLSearchParams({ nombre: file.name, ...(text ? { texto: text } : {}) })
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `${friendFileUrl(code)}?${query}`)
    xhr.withCredentials = true
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total)
    xhr.onload = () => {
      let body: { mensaje?: FriendMessage; error?: string } = {}
      try {
        body = JSON.parse(xhr.responseText) as typeof body
      } catch {
        /* Sin JSON: se usa el aviso de siempre. */
      }
      if (xhr.status >= 200 && xhr.status < 300 && body.mensaje) resolve(body.mensaje)
      else reject(new Error(body.error || t('No se pudo enviar. Inténtalo de nuevo.')))
    }
    xhr.onerror = () => reject(new Error(t('No se pudo enviar. Inténtalo de nuevo.')))
    xhr.send(file)
  })
}
