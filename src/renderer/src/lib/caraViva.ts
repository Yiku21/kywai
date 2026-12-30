/*
 * Las caras de las personas (la tuya, la de tus amigos en su chat, en Compartir y en las pizarras) están vivas,
 * como los agentes (8 dic 2026: «que la imagen de perfil también tenga animaciones… mira cómo animar todos»): respira,
 * se balancea un poco, mira a los lados y parpadea. Va dentro del propio SVG (un <style>), así funciona también en un
 * <img>; con «reducir movimiento» del sistema se queda quieta.
 */
const ANIMACION =
  '<style>' +
  '.k-cara{transform-box:view-box;transform-origin:50px 86px;animation:k-resp 3.8s ease-in-out infinite}' +
  '.k-ojos{transform-box:fill-box;transform-origin:center;animation:k-parp 5.2s ease-in-out infinite,k-mira 9s ease-in-out infinite}' +
  '@keyframes k-resp{0%,100%{transform:translateY(0) scale(1,1)}50%{transform:translateY(-3px) scale(1.02,.98)}}' +
  '@keyframes k-parp{0%,90%,100%{scale:1 1}93%{scale:1 .08}96%{scale:1 1}}' +
  '@keyframes k-mira{0%,22%,100%{translate:0 0}30%,46%{translate:-3.4px 0}54%,70%{translate:3.4px .8px}78%{translate:0 0}}' +
  '@media (prefers-reduced-motion:reduce){.k-cara,.k-ojos{animation:none}}' +
  '</style>'

/** Añade la animación al SVG de blobatar: fondo quieto, cara (cabeza + ojos) en un grupo que respira, ojos aparte. */
export function animarCara(svg: string): string {
  const abre = svg.indexOf('>') + 1
  const cierra = svg.lastIndexOf('</svg>')
  if (abre <= 0 || cierra < 0) return svg
  let cuerpo = svg.slice(abre, cierra)
  // Primero va el círculo del fondo (si lo hay): se queda fuera del grupo que se mueve.
  const cara = cuerpo.indexOf('<g ')
  if (cara < 0) return svg
  const fondo = cuerpo.slice(0, cara)
  cuerpo = cuerpo.slice(cara)
  // El último grupo es el de los ojos.
  const ojos = cuerpo.lastIndexOf('<g ')
  if (ojos > 0) cuerpo = cuerpo.slice(0, ojos) + '<g class="k-ojos" ' + cuerpo.slice(ojos + 3)
  return svg.slice(0, abre) + ANIMACION + fondo + '<g class="k-cara">' + cuerpo + '</g>' + svg.slice(cierra)
}
