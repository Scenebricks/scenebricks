import type { Vector3 } from 'three'
import { hanger, onSpan, railSpans, type Track } from './rail'

type Landing = { id: string; seconds: number; lateral: number }

/** Find where a ballistic jump reaches each bar on the way down. Hold
 * longitudinal velocity fixed and solve only for a sideways impulse.
 * The catch still requires a swept contact. No mid-flight teleport. */
export function createTransfers(tracks: Track[], dt: number) {
  const spans = railSpans(tracks)
  const create = (): Landing => ({ id: '', seconds: 0, lateral: Infinity })
  const left = create(),
    right = create(),
    same = create()
  function predict(
    source: Track,
    p: Vector3,
    v: Vector3,
    side: Vector3,
    direction: number,
    lift: number,
    reach: number,
  ) {
    for (const slot of [left, right, same]) {
      slot.id = ''
      slot.lateral = Infinity
    }
    const fx = side.z * direction,
      fz = -side.x * direction
    const speed = fx * v.x + fz * v.z
    if (speed < 1.25) return
    for (const span of spans) {
      const returning = span.id === source.id
      if (returning && source.spans.length === 1) continue
      const { axis, normal, start } = span
      const dot = axis.x * fx + axis.z * fz
      if (Math.abs(dot) < 0.55) continue
      const x = start.x - p.x,
        z = start.z - p.z
      const origin = -(x * fx + z * fz) / dot
      const rate = speed / dot
      const height = start.y + origin * axis.y - hanger / normal.y - p.y
      const up = v.y + lift - 7 * dt - rate * axis.y
      const disc = up * up - 28 * height
      if (disc <= 0) continue
      const seconds = (up + Math.sqrt(disc)) / 14
      const along = origin + seconds * rate
      if (seconds < 0.22 || seconds > 1.04 || !onSpan(span, along, 0.01)) continue
      const offset = ((x + axis.x * along) * side.x + (z + axis.z * along) * side.z) * direction
      if (!returning && Math.abs(offset) < 0.32) continue
      const lateral = offset / seconds
      if (Math.abs(offset) > reach || Math.abs(lateral) > 6.1) continue
      const slot = returning ? same : offset < 0 ? left : right
      if (Math.abs(lateral) >= Math.abs(slot.lateral)) continue
      const approach = speed * dot + lateral * direction * (axis.x * side.x + axis.z * side.z)
      if (approach * Math.sign(dot) < 1.25 * normal.y) continue
      Object.assign(slot, { id: span.id, seconds, lateral })
    }
  }
  return { predict, left, right, same }
}
