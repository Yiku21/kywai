// La noche del espacio 3D: nada de filtros encima de la imagen, la noche es luz de verdad. Aquí, cuánto brilla de más
// lo que tiene luz propia; el cielo y las luces de noche están en palette.ts (nightOf).
import * as THREE from 'three'

/** Lo que tenía cada material antes de la noche (para volver a él al amanecer). */
interface Saved { ei?: number; eiSet?: number; color?: THREE.Color; colorSet?: THREE.Color }

/**
 * Aplica la noche [night] a un material: el brillo propio (emissive) sube hasta el doble y los trazos de neón sin
 * luz (MeshBasic sin tone mapping, los que se ven por el bloom) se aclaran.
 * Si el código de la pieza cambia el valor por su cuenta, se toma ese como el nuevo de día.
 */
export function tuneForNight(m: THREE.Material, night: number): void {
  const saved = (m.userData.night ??= {}) as Saved
  const std = m as THREE.MeshStandardMaterial
  if (std.isMeshStandardMaterial && std.emissive && std.emissiveIntensity > 0 && std.emissive.r + std.emissive.g + std.emissive.b > 0.02) {
    if (saved.eiSet === undefined || std.emissiveIntensity !== saved.eiSet) saved.ei = std.emissiveIntensity
    std.emissiveIntensity = saved.eiSet = saved.ei! * (1 + night)
  } else if ((m as THREE.MeshBasicMaterial).isMeshBasicMaterial && !m.toneMapped) {
    const basic = m as THREE.MeshBasicMaterial
    if (!saved.colorSet || !basic.color.equals(saved.colorSet)) saved.color = basic.color.clone()
    basic.color.copy(saved.color!).multiplyScalar(1 + 0.6 * night)
    saved.colorSet = basic.color.clone()
  }
}
