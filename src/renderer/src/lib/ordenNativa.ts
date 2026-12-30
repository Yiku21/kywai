/** La app nueva guarda la capacidad en su puente; las ventanas antiguas siguen usando la navegación de siempre. */
export function pedirOrdenNativa(destino: string): void {
  if (window.top !== window) return
  const puente = (window as Window & { __KYWAI_ORDEN_NATIVA__?: (url: string) => void }).__KYWAI_ORDEN_NATIVA__
  if (puente) puente(destino)
  else window.location.assign(destino)
}
