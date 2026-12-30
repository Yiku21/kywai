// «Manos libres»: lo que comparten la interfaz y el motor (ver src/main/manosLibres.ts).

/** ¿Lo dicho es la orden de parar? (solo la orden, no una frase que la contiene: «para» sí, «para abrir…» no). */
export function isStopPhrase(text: string): boolean {
  const t = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[,.!?¡¿]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (t === 'detente que') return true
  return /^(?:(?:oye |por favor )?(?:kywai |kiwi )?)(?:para|parar|parate|detente|alto|stop|basta|quieto|cancela|cancelar)(?: ya| todo| por favor| porfa| ahora| para)*$/.test(
    t
  )
}
