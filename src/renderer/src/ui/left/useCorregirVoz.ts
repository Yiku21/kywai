// Corregir por voz lo que ya está escrito en el cuadro del chat. Va con su propio botón, aparte del dictado: así kywai
// nunca tiene que adivinar si «acórtalo» es parte de lo que dictas o algo que le pides. Lo corregido se puede deshacer.
import { useEffect, useRef, useState } from 'react'
import type { CoworkApi } from '@shared/types'
import { ordenLocal } from '@shared/corregirTexto'
import { transcribeDictation } from '@/lib/api'
import { POLISH_MS, startLiveDictation, type LiveDictation } from '@/lib/dictadoVivo'
import { lang, t } from '@/lib/i18n'
import { currentDraftChat, useComposer } from './composerStore'

/** Callarse esto da la orden por terminada: son frases cortas. */
const ORDER_PAUSE_MS = 1300

interface Job {
  live: LiveDictation | null
  /** El texto al pedirlo: si cambia mientras tanto, manda lo nuevo y la corrección se tira. */
  base: string
  chat: string | null
  finishing: boolean
}

interface Fix {
  before: string
  after: string
  order: string
  chat: string | null
}

export type FixPhase = 'starting' | 'listening' | 'thinking'

export function useCorregirVoz(o: { api: CoworkApi | null; onLevel(level: number): void; onError(e: unknown): void }) {
  const [phase, setPhase] = useState<FixPhase | null>(null)
  const [order, setOrder] = useState('')
  const [fixes, setFixes] = useState<Fix[]>([])
  const fixesRef = useRef<Fix[]>([])
  const job = useRef<Job | null>(null)
  const text = useComposer((c) => c.text)

  const put = (next: Fix[]): void => {
    fixesRef.current = next
    setFixes(next)
  }
  /** La última corrección, solo mientras el texto sigue siendo el que dejó. */
  const valid = (f: Fix | undefined, now: string): f is Fix => !!f && f.after === now && f.chat === currentDraftChat()
  const last = fixes.at(-1)

  function cancel(): void {
    job.current?.live?.cancel()
    job.current = null
    setPhase(null)
  }

  // Si el texto cambia (escribes, envías) o te vas a otro chat, la corrección en marcha se deja.
  useEffect(
    () =>
      useComposer.subscribe((c) => {
        const j = job.current
        if (j && (c.text !== j.base || currentDraftChat() !== j.chat)) cancel()
      }),
    []
  )
  useEffect(
    () => () => {
      job.current?.live?.cancel()
      job.current = null
    },
    []
  )

  function undo(): void {
    const f = fixesRef.current.at(-1)
    if (!valid(f, useComposer.getState().text)) return
    put(fixesRef.current.slice(0, -1))
    useComposer.getState().setText(f.before)
    useComposer.getState().requestFocus()
  }

  /** `prefix`: la orden «/…» de la función elegida; no se corrige. */
  async function start(prefix: string): Promise<void> {
    const a = o.api
    const base = useComposer.getState().text
    if (!a || job.current || !base.slice(prefix.length).trim()) return
    const j: Job = { live: null, base, chat: currentDraftChat(), finishing: false }
    job.current = j
    setOrder('')
    setPhase('starting')
    try {
      if (!(await a.requestMicrophone())) throw Object.assign(new Error('mic'), { name: 'NotAllowedError' })
      if (job.current !== j) return
      const live = await startLiveDictation({
        pauseMs: ORDER_PAUSE_MS,
        transcribe: (wav, pass) => transcribeDictation(a, wav, pass, lang()),
        onText: (said) => job.current === j && setOrder(said),
        onError: (e) => {
          if (job.current !== j) return
          cancel()
          o.onError(e)
        },
        onLevel: o.onLevel,
        onPhrase: () => void finish(prefix),
        onQuiet: () => job.current === j && cancel(),
        onEnded: () => void finish(prefix)
      })
      if (job.current !== j) return live.cancel()
      j.live = live
      setPhase('listening')
    } catch (e) {
      if (job.current !== j) return
      cancel()
      o.onError(e)
    }
  }

  /** Ya lo has dicho (te callaste, o pulsaste el botón o Intro): se hace. */
  async function finish(prefix: string): Promise<void> {
    const a = o.api
    const j = job.current
    if (!a || !j?.live || j.finishing) return
    j.finishing = true
    setPhase('thinking')
    try {
      await j.live.finish(POLISH_MS)
      if (job.current !== j) return
      const said = j.live.text().trim()
      setOrder(said)
      if (!said) throw new Error(t('No se entendió nada. Revisa que el micrófono sea el correcto y que no esté silenciado.'))
      const local = ordenLocal(said)
      if (local === 'deshacer') {
        if (!valid(fixesRef.current.at(-1), j.base)) throw new Error(t('No hay ninguna corrección que deshacer.'))
        cancel()
        return undo()
      }
      if (!a.corregirTexto) throw new Error(t('Actualiza kywai para corregir por voz.'))
      const fixed = local === 'borrar' ? '' : await a.corregirTexto({ text: j.base.slice(prefix.length), order: said })
      if (job.current !== j) return
      const after = prefix + fixed
      if (after === j.base) throw new Error(t('No supe qué cambiar con «{order}». El texto sigue igual.', { order: said }))
      cancel()
      put([...fixesRef.current.filter((f) => f.chat === j.chat).slice(-19), { before: j.base, after, order: said, chat: j.chat }])
      useComposer.getState().setText(after)
      useComposer.getState().requestFocus()
    } catch (e) {
      // Si se dejó a medias (la ✕, o cambió el texto), su fallo ya no le importa a nadie.
      if (job.current !== j) return
      cancel()
      o.onError(e)
    }
  }

  return { phase, order, last: valid(last, text) ? last : null, start, finish, cancel, undo }
}
