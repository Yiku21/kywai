// Sonidos que cambian los mods (kywai-mod.json → «sounds»): un aviso de kywai («llega un mensaje», «acaba una
// tarea»…) suena como dice el mod: una frase dicha en voz alta con la voz del sistema («say») o un audio suyo («file»).
// Si dos mods encendidos cambian el mismo aviso, gana el que se instaló antes (como con las órdenes). Respeta el
// volumen y el silencio de «Efectos y avisos», y la cola de siempre (audio.ts).
import { useEffect } from 'react'
import { Howl } from 'howler'
import type { ModInfo, ModSound } from '@shared/extensions'
import { setSfxOverride, type SfxName } from './audio'
import { api } from './api'

export interface ActiveModSound extends ModSound { mod: string }

/** Qué aviso cambia cada mod encendido (el primero gana). */
export function pickModSounds(mods: ModInfo[]): Map<string, ActiveModSound> {
  const out = new Map<string, ActiveModSound>()
  for (const m of mods) {
    if (!m.enabled) continue
    for (const so of m.sounds ?? []) if (!out.has(so.on)) out.set(so.on, { ...so, mod: m.name })
  }
  return out
}

/** Cuánto tarda más o menos en decirse una frase (segundos), para que el siguiente aviso no la pise. */
export function sayDuration(text: string): number {
  return Math.min(6, 0.5 + text.length * 0.075)
}

/** Dice la frase con la voz del sistema, en el idioma de la interfaz. Devuelve null si el navegador no sabe hablar. */
export function speakModSound(text: string, gain: number): number | null {
  const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined
  if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return null
  const u = new SpeechSynthesisUtterance(text)
  u.volume = Math.max(0, Math.min(1, gain))
  const lang = document.documentElement.lang
  if (lang) u.lang = lang
  synth.speak(u)
  return sayDuration(text)
}

const clips = new Map<string, Howl>()
const clipKey = (so: ActiveModSound): string => `${so.mod}/${so.on}/${so.file}`

/** Prepara los audios de los mods (los que ya estaban se reutilizan; los que sobran se liberan). */
async function loadClips(sounds: Map<string, ActiveModSound>): Promise<void> {
  const want = new Set([...sounds.values()].filter((so) => so.file).map(clipKey))
  for (const [k, clip] of clips) if (!want.has(k)) { clip.unload(); clips.delete(k) }
  for (const so of sounds.values()) {
    if (!so.file || clips.has(clipKey(so)) || !api?.modSound) continue
    const url = await api.modSound(so.mod, so.on).catch(() => null)
    if (url && !clips.has(clipKey(so))) clips.set(clipKey(so), new Howl({ src: [url], preload: true, html5: false }))
  }
}

/** Lo que suena en lugar del aviso de kywai, o null si ningún mod lo cambia (o su audio aún no está listo). */
export function playModSound(sounds: Map<string, ActiveModSound>, name: SfxName, gain: number): number | null {
  const so = sounds.get(name)
  if (!so) return null
  if (gain <= 0) return 0
  if (so.say) return speakModSound(so.say, gain)
  const clip = so.file ? clips.get(clipKey(so)) : undefined
  if (!clip) return null
  clip.volume(gain)
  clip.play()
  const d = clip.duration()
  return d > 0 ? Math.min(d, 8) : 1.5
}

/** Mantiene puestos los sonidos de los mods encendidos: al cargar y al instalar, encender, apagar o quitar uno. */
export function useModSoundsApplier(mods: ModInfo[]): void {
  useEffect(() => {
    const sounds = pickModSounds(mods)
    void loadClips(sounds)
    setSfxOverride(sounds.size ? (name, gain) => playModSound(sounds, name, gain) : null)
  }, [mods])
}
