import { MathUtils, type PerspectiveCamera } from 'three'
import type { Halfpipe } from './index'

/** Follow along the open side. Aim slightly ahead on the flat and open the
 * framing towards either lip. The camera never inherits a spin or flip. */
export function followPipe(
  camera: PerspectiveCamera,
  pipe: Halfpipe,
  orbit?: { yaw: number; pitch: number },
) {
  const { position: p, normal, velocity } = pipe.board.state
  const { z, half, radius, lip, y } = pipe.profile
  const wall = MathUtils.clamp((p.z - z) / (half + radius), -1, 1)
  const arc = MathUtils.smoothstep(Math.abs(wall), 0.34, 1)
  const targetY = p.y + 0.13 + normal.y * 0.67 + velocity.y * 0.015
  const targetZ = p.z + normal.z * 0.68 + velocity.z * 0.056
  const distance = (6.1 - 1.45 * arc) * Math.max(1, 0.92 / camera.aspect)
  const angle = (orbit?.yaw ?? 0) - wall * 0.54
  const pitch = MathUtils.clamp((orbit?.pitch ?? 0.26) + 0.09 * arc, 0.09, 1.2)
  const x = p.x - distance * Math.cos(angle) * Math.cos(pitch)
  const eyeZ = targetZ + distance * Math.sin(angle) * Math.cos(pitch)
  const eyeY = targetY + distance * Math.sin(pitch)
  // On manual orbit, raise the eye clear of a transition or rear deck.
  const outside = MathUtils.smoothstep(Math.abs(eyeZ - z), half, half + radius)
  camera.position.set(x, Math.max(eyeY, y + (lip + 1.4) * outside), eyeZ)
  camera.lookAt(p.x, targetY, targetZ)
}
