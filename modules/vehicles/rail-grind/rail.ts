import { Vector3 } from 'three'

/** Metres in the host scene. Endpoints lie on top of the metal, along its centreline. */
export interface Rail {
  id: string
  start: Vector3
  end: Vector3
}

// The bottom of the two hangers sits above the wheels' rolling plane.
export const hanger = 0.0335
const alignment = Math.cos((28 * Math.PI) / 180)
export const inset = 0.18

export function prepareRails(rails: readonly Rail[]) {
  const ids = new Set<string>()
  return rails.map(({ id, start, end }) => {
    if (typeof id !== 'string' || !id.trim() || ids.has(id)) throw Error('Expected a unique rail id')
    ids.add(id)
    const axis = new Vector3().subVectors(end, start)
    const length = axis.length()
    const run = Math.hypot(axis.x, axis.z)
    if (!Number.isFinite(length) || length < 0.6 || Math.abs(axis.y) > run * 0.5)
      throw RangeError('Rail ' + id + ' needs at least 0.6 m of length and at most 50% grade')
    axis.normalize()
    const side = new Vector3(-axis.z, 0, axis.x).normalize()
    const normal = new Vector3().crossVectors(side, axis)
    return { id, start: start.clone(), axis, length, side, normal }
  })
}
export type Track = ReturnType<typeof prepareRails>[number]

export function createProbe(tracks: Track[]) {
  const before = new Vector3(),
    after = new Vector3(),
    contact = new Vector3()

  // Sweep the board's support plane through the rail top. Resolve competing
  // hits by time of crossing, then by lateral proximity.
  function catchRail(
    from: Vector3,
    to: Vector3,
    velocity: Vector3,
    radius: number,
    skip: string | null,
    returning: string | null = null,
    guided: string | null = null,
  ) {
    const speed = Math.hypot(velocity.x, velocity.z)
    if (speed < 1.25 && !returning) return
    let best: { rail: Track; time: number; offset: number; along: number; speed: number } | undefined
    for (const rail of tracks) {
      if (rail.id === skip) continue
      const { side, normal, axis, start, length } = rail
      if (speed < (rail.id === returning ? 0.42 * normal.y : 1.25)) continue
      const forward = velocity.x * side.z - velocity.z * side.x
      // A late assist can already have turned the deck parallel while
      // the last of its sideways motion is still carrying it onto the bar.
      if (rail.id === guided ? Math.abs(forward) < 1.25 : Math.abs(forward) < alignment * speed) continue
      const a = before.subVectors(from, start).dot(normal) + hanger
      const b = after.subVectors(to, start).dot(normal) + hanger
      if (a < 0 || b > 0 || b >= a) continue
      const time = a / (a - b)
      contact.lerpVectors(before, after, time)
      const along = contact.dot(axis)
      const offset = contact.dot(side)
      if (along < inset || along > length - inset || Math.abs(offset) > radius) continue
      if (
        best &&
        (time > best.time || (time === best.time && Math.abs(offset) >= Math.abs(best.offset)))
      )
        continue
      // Convert the horizontal approach into tangential speed. A hard landing
      // damps the normal component instead of accelerating the skater.
      best = { rail, time, along, offset, speed: rail.id === returning ? forward / normal.y : forward }
    }
    return best
  }

  // Anticipate a descending crossing for the aerial turn only. The real
  // catch still requires a swept hit, even if a bumper interrupts the arc.
  function approach(
    position: Vector3,
    velocity: Vector3,
    radius: number,
    skip: string | null,
    dt: number,
    returning: string | null = null,
  ) {
    const speed = Math.hypot(velocity.x, velocity.z)
    let nearest = Infinity
    if (speed < 1.25 && !returning) return nearest
    for (const { id, side, normal, axis, start, length } of tracks) {
      if (speed < (id === returning ? 0.42 * normal.y : 1.25)) continue
      if (id === skip || Math.abs(velocity.x * side.z - velocity.z * side.x) < alignment * speed)
        continue
      const height = before.subVectors(position, start).dot(normal) + hanger
      // Semi-implicit gravity in Skateboard moves y by vy*t - 7*t*(t+dt).
      const g = 7 * normal.y
      const v = velocity.dot(normal) - g * dt
      const discriminant = v * v + 4 * g * height
      if (discriminant < 0) continue
      const t = (v + Math.sqrt(discriminant)) / (2 * g)
      if (t < 0 || t >= nearest || t > 0.28) continue
      contact.copy(before).addScaledVector(velocity, t)
      contact.y -= 7 * t * (t + dt)
      const along = contact.dot(axis)
      if (along >= inset && along <= length - inset && Math.abs(contact.dot(side)) <= radius) nearest = t
    }
    return nearest
  }

  // Approaching the end or side at ground level without an ollie is a trip.
  // Only trigger on entry so a player recovering beside the rail can leave.
  function impact(from: Vector3, to: Vector3) {
    for (const { start, side, axis, length } of tracks) {
      before.subVectors(from, start)
      after.subVectors(to, start)
      const slope = Math.hypot(axis.x, axis.z)
      const along = (after.x * side.z - after.z * side.x) / slope
      const height = along * axis.y - after.y
      if (height < 0.1 || height > 1.25 || along < -0.25 || along > length + 0.25) continue
      const prior = (before.x * side.z - before.z * side.x) / slope
      if (
        Math.abs(after.dot(side)) <= 0.145 &&
        (Math.abs(before.dot(side)) > 0.145 || prior < -0.25 || prior > length + 0.25)
      )
        return { side, sign: before.dot(side) < 0 ? -1 : 1 }
    }
  }
  return { catchRail, impact, approach }
}
