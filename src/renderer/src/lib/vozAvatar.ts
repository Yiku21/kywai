import { create } from 'zustand'
import type { useLiveVoice } from './liveVoice'

type Micro = Pick<ReturnType<typeof useLiveVoice.getState>, 'phase' | 'listen' | 'talking' | 'muted' | 'waiting' | 'dormant'>

/** La fase puede durar más que la pulsación o el permiso para escuchar. */
export function escuchaAvatar(v: Micro): boolean {
  return (v.phase === 'listening' || v.phase === 'hearing') && !v.muted && !v.waiting && !v.dormant &&
    (v.listen !== 'ptt' || v.talking)
}

/**
 * «Cara animada» de «Hablar con kywai» (19 dic 2026): en vez del logo de las tres gotas girando, sale un avatar que
 * escucha, piensa, habla y reacciona en directo, con un color para cada emoción (el avatar de kywai pocket, LiveAvatar.tsx). Empezó como
 * prueba y el equipo la dejó como lo oficial: viene encendida. Quien la apague vuelve al logo (se guarda en este dispositivo).
 */
const KEY = 'kywai.voz.avatar.v1'

function leer(): boolean {
  try {
    return localStorage.getItem(KEY) !== '0'
  } catch {
    return true
  }
}

interface VozAvatar {
  on: boolean
  set: (on: boolean) => void
}

export const useVozAvatar = create<VozAvatar>((set) => ({
  on: leer(),
  set: (on) => {
    try {
      if (on) localStorage.removeItem(KEY)
      else localStorage.setItem(KEY, '0')
    } catch {
      /* sin almacenamiento: solo dura esta sesión */
    }
    set({ on })
  }
}))

export type SentimientoVoz = 'delighted' | 'curious' | 'unsure' | 'warm' | null

/**
 * Qué cara poner según lo último que dijo kywai: alegría si celebra o da algo por hecho, curiosidad si pregunta, duda si
 * algo falló. Es una lectura rápida (sin pedir nada al modelo): se ejecuta cada vez que llega una frase.
 */
export function sentimientoDe(texto: string): SentimientoVoz {
  const s = texto.toLowerCase()
  if (!s.trim()) return null
  if (/\b(no (pude|puedo|he podido|se pudo|encuentro)|lo siento|perd[oó]n|error|fall[oó]|problema|sorry|couldn'?t|can'?t|failed)\b/.test(s)) return 'unsure'
  if (/(!|\b(genial|perfecto|listo|hecho|terminad[oa]|claro que s[ií]|me alegra|great|done|awesome|perfect)\b)/.test(s)) return 'delighted'
  if (/\?\s*$|¿/.test(s)) return 'curious'
  return 'warm'
}
