// Lo que una tarea ocupa mientras trabaja (el agente, sus herramientas con su clave temporal, sus temporizadores, quien
// la revisa) se suelta siempre y una sola vez, también si algo falla a medias (27 dic 2026). Antes, un fallo entre coger
// y soltar dejaba al agente «ocupado» hasta reiniciar kywai.

/** Suelta algo una sola vez, aunque se llame más. Si falla al soltarlo, se anota y lo demás sigue. */
export function once(drop: () => void): () => void {
  let done = false
  return () => {
    if (done) return
    done = true
    try {
      drop()
    } catch (e) {
      console.warn('[cowork] no se pudo soltar algo de una tarea', e)
    }
  }
}

export class Lease {
  private drops: (() => void)[] = []
  private over = false

  /** Apunta cómo se suelta algo y devuelve la función, por si toca antes del final. */
  add(drop: () => void): () => void {
    const one = once(drop)
    // Si ya se cerró (la tarea se detuvo mientras se preparaba), se suelta en el acto.
    if (this.over) one()
    else this.drops.push(one)
    return one
  }

  /** Lo suelta todo, empezando por lo último que se cogió. Llamarla otra vez no hace nada. */
  dispose(): void {
    this.over = true
    for (const one of this.drops.splice(0).reverse()) one()
  }
}
