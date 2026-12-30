// Cuando kywai no está delante (estás en otra app o la ventana está minimizada u oculta), las animaciones de adorno
// de los peluches y del espacio 2D (respirar, parpadear, los «Zz»…) se paran en el fotograma en el que estaban y
// siguen al volver. Medido el 25 nov de 2026: esas ~33 animaciones gastaban ~34 % de procesador con kywai en reposo;
// paradas, ~1 %. Solo marca la página con data-away; lo que se para lo dicen PlushAvatar.module.css y Space2D.module.css.
// Un iframe propio con el foco (el reproductor de música) cuenta como «delante», igual que en el 3D (World.tsx).

/** ¿Está kywai fuera de la vista o sin el foco? */
export function isAway(doc: Pick<Document, 'hidden' | 'hasFocus'>): boolean {
  return doc.hidden || !doc.hasFocus()
}

export function startAwayPause(doc: Document = document, win: Window = window): () => void {
  const root = doc.documentElement
  const update = (): void => {
    if (isAway(doc)) root.dataset.away = ''
    else delete root.dataset.away
  }
  // Al perder el foco, document.hasFocus() aún no ha cambiado: se mira en la siguiente vuelta.
  const later = (): void => void win.setTimeout(update, 0)
  win.addEventListener('focus', later)
  win.addEventListener('blur', later)
  doc.addEventListener('visibilitychange', update)
  update()
  return () => {
    win.removeEventListener('focus', later)
    win.removeEventListener('blur', later)
    doc.removeEventListener('visibilitychange', update)
    delete root.dataset.away
  }
}
