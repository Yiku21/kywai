// La pizarra abierta le presta a la voz en directo de la web de kywai Colab lo único que necesita de ella: su nombre, cómo pasar
// un encargo a los agentes (con el contexto de la pizarra: qué hay, qué está seleccionado) y cómo enseñar un aviso. Sin
// dependencias, para que lo lean a la vez el lienzo (que lo rellena) y la voz de la web (src/renderer/src/colabWeb/liveVoice.ts).
// En la app de escritorio nadie lo lee: allí la voz tiene su propio camino (el chat del proyecto).

export interface PizarraParaLaVoz {
  nombre: string
  /** Manda el encargo a los agentes igual que la barra (con el contexto de la pizarra). Devuelve si salió. */
  encargar: (texto: string) => Promise<boolean>
  /** Enseña un aviso sobre la pizarra (lo que le pasa a la voz: sin micrófono, sin minutos…). */
  avisar: (texto: string) => void
}

let actual: PizarraParaLaVoz | null = null

/** La pizarra que se abre se registra; al cerrarla se quita (null). */
export function registrarPizarraParaLaVoz(p: PizarraParaLaVoz | null): void {
  actual = p
}

export function pizarraParaLaVoz(): PizarraParaLaVoz | null {
  return actual
}
