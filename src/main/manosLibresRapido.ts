// «Manos libres»: lo que se hace al momento, sin preguntar al modelo (18 dic 2026, ideas de OpenSky que el equipo eligió).
//
// - Órdenes fijas: «pestaña nueva», «atrás», «baja»… son un atajo de teclado. Pasar por el modelo con visión cuesta
//   segundos; pulsar la tecla, décimas (OpenSky mide 0,27 s de la voz al cambio en pantalla).
// - Números encima de lo que se puede pulsar: «enséñame los números» pone un número sobre cada botón o enlace y luego
//   «clic en el 3» pulsa justo ahí. Para cuando el clic por descripción falla.

/** Una orden fija: el atajo que se pulsa y cómo se cuenta. */
export interface QuickKey {
  kind: 'tecla'
  tecla: string
  motivo: string
}
export interface QuickNumbers {
  kind: 'numeros'
}
export interface QuickClick {
  kind: 'clic'
  numero: number
  doble: boolean
}
export type Quick = QuickKey | QuickNumbers | QuickClick

/** Quita lo que sobra al hablar: mayúsculas, acentos, signos, «por favor», «ahora», «oye kywai»… */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[¡!¿?.,;:"«»]/g, ' ')
    .replace(/\b(por favor|porfa|ahora|oye|vale|venga|kywai|quiwai|kiwi)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const KEYS: { re: RegExp; tecla: string; motivo: string }[] = [
  { re: /^(abre |abreme |pon |ponme )?(una )?(nueva pestana|pestana nueva)( nueva)?$/, tecla: 'cmd+t', motivo: 'Pestaña nueva' },
  { re: /^(cierra|cerrar|quita) (la |esta )?pestana$/, tecla: 'cmd+w', motivo: 'Cerrar la pestaña' },
  { re: /^(ve |vete |vuelve |volver |ir )?(hacia )?atras$|^pagina anterior$/, tecla: 'alt+izquierda', motivo: 'Atrás' },
  { re: /^(ve |vete |ir )?(hacia )?adelante$|^pagina siguiente$/, tecla: 'alt+derecha', motivo: 'Adelante' },
  { re: /^(recarga|recargar|refresca|actualiza)( la pagina)?$/, tecla: 'cmd+r', motivo: 'Recargar la página' },
  { re: /^(baja|bajar|sigue bajando|mas abajo|desplaza abajo|scroll abajo)( un poco( mas)?)?$/, tecla: 'avpag', motivo: 'Bajar' },
  { re: /^(sube|subir|sigue subiendo|mas arriba|desplaza arriba|scroll arriba)( un poco( mas)?)?$/, tecla: 'repag', motivo: 'Subir' },
  { re: /^(ve |vete |ir )?(arriba del todo|al principio)$/, tecla: 'inicio', motivo: 'Arriba del todo' },
  { re: /^(ve |vete |ir )?(abajo del todo|al final)$/, tecla: 'fin', motivo: 'Abajo del todo' },
  { re: /^copia(lo)?$/, tecla: 'cmd+c', motivo: 'Copiar' },
  { re: /^pega(lo)?$/, tecla: 'cmd+v', motivo: 'Pegar' },
  { re: /^deshaz(lo)?$|^deshacer$/, tecla: 'cmd+z', motivo: 'Deshacer' },
  { re: /^(ventana nueva|nueva ventana)$/, tecla: 'cmd+n', motivo: 'Ventana nueva' },
  { re: /^(pulsa |dale (a )?)?(enter|intro)$/, tecla: 'enter', motivo: 'Enter' },
  { re: /^(pulsa )?(escape|esc)$/, tecla: 'escape', motivo: 'Escape' }
]

const WORD_NUMBERS: Record<string, number> = {
  uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10,
  once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20
}

/** Lo dicho es una orden que se hace sin el modelo, o null. */
export function quickCommand(text: string): Quick | null {
  const t = normalize(text).replace(/^clicen /,'clic en ')
  if (!t || t.split(' ').length > 6) return null
  for (const k of KEYS) if (k.re.test(t)) return { kind: 'tecla', tecla: k.tecla, motivo: k.motivo }
  if (/^(ensena(me)?|muestra(me)?|pon(me)?|saca)( los)? numeros$|^numeros$/.test(t)) return { kind: 'numeros' }
  const m = t.match(/^(doble )?(clic|click|clique|clice|pulsa|toca|dale)( doble)?( en| a)?( el| la)?( numero)? (\d{1,2}|[a-z]+)$/)
  if (m) {
    const n = /^\d+$/.test(m[7]) ? Number(m[7]) : WORD_NUMBERS[m[7]]
    if (n && n >= 1 && n <= MAX_LABELS) return { kind: 'clic', numero: n, doble: Boolean(m[1] || m[3]) }
  }
  return null
}

/** Cuántos números como mucho (más se amontonan y el modelo tarda más en listarlos). */
export const MAX_LABELS = 20
