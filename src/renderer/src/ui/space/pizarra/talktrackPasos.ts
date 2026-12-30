// Talktrack de kywai Colab (como el de Miro): grabas tu voz (y tu cámara, si quieres) mientras recorres la
// pizarra; se guarda el audio o vídeo como archivo y, aparte, por dónde ibas mirando. Al reproducirlo, la
// pizarra se mueve sola por el mismo camino mientras suena la explicación.

/** Dónde miraba quien grabó (centro y zoom de la vista) a los `t` ms de empezar. */
export interface PasoTalktrack {
  t: number
  cx: number
  cy: number
  zoom: number
}

/** Añade un paso solo si la vista cambió (para no guardar miles de pasos iguales). */
export function anadirPaso(pasos: PasoTalktrack[], p: PasoTalktrack): PasoTalktrack[] {
  const u = pasos[pasos.length - 1]
  if (u && Math.abs(u.cx - p.cx) < 0.5 && Math.abs(u.cy - p.cy) < 0.5 && Math.abs(u.zoom - p.zoom) < 0.002) return pasos
  return [...pasos, { t: Math.max(0, Math.round(p.t)), cx: Math.round(p.cx * 10) / 10, cy: Math.round(p.cy * 10) / 10, zoom: Math.round(p.zoom * 1000) / 1000 }]
}

/** La vista a los `t` ms: interpola entre los dos pasos que lo rodean. */
export function vistaEnTalktrack(pasos: PasoTalktrack[], t: number): Omit<PasoTalktrack, 't'> | null {
  if (!pasos.length) return null
  if (t <= pasos[0].t) return { cx: pasos[0].cx, cy: pasos[0].cy, zoom: pasos[0].zoom }
  for (let i = 1; i < pasos.length; i++) {
    const b = pasos[i]
    if (t <= b.t) {
      const a = pasos[i - 1]
      const k = b.t === a.t ? 1 : (t - a.t) / (b.t - a.t)
      return { cx: a.cx + (b.cx - a.cx) * k, cy: a.cy + (b.cy - a.cy) * k, zoom: a.zoom + (b.zoom - a.zoom) * k }
    }
  }
  const u = pasos[pasos.length - 1]
  return { cx: u.cx, cy: u.cy, zoom: u.zoom }
}

/** Los pasos guardados en un objeto, validados (lo que no encaje se descarta). */
export function pasosDe(data: Record<string, unknown>): PasoTalktrack[] | null {
  const v = data.talktrack
  if (!Array.isArray(v)) return null
  const ok = v.filter((p): p is PasoTalktrack => !!p && typeof p === 'object' && ['t', 'cx', 'cy', 'zoom'].every((k) => typeof (p as Record<string, unknown>)[k] === 'number'))
  return ok.sort((a, b) => a.t - b.t)
}

/** El formato que acepta este equipo para grabar (vídeo con cámara o solo audio). */
export function formatoGrabacion(conCamara: boolean, soporta: (tipo: string) => boolean): string {
  const opciones = conCamara ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'] : ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4']
  return opciones.find((o) => soporta(o)) ?? ''
}
