import { CatmullRomCurve3, Vector3 } from 'three'

/** Positions along the crown of the bar, in metres. Optional interior
 * knots describe one continuous, open centripetal Catmull-Rom curve. */
export interface Rail {
  id: string
  start: Vector3
  via?: readonly Vector3[]
  end: Vector3
}

export const hanger = 0.0335
const alignment = Math.cos((28 * Math.PI) / 180)
export const inset = 0.18
const chord = 0.18

export function prepareRails(rails: readonly Rail[]) {
  const ids = new Set<string>()
  return rails.map(({ id, start, end, via = [] }) => {
    if (typeof id !== 'string' || !id.trim() || ids.has(id)) throw Error('Expected a unique rail id')
    ids.add(id)
    if (!Array.isArray(via) || via.length > 128) throw RangeError('Expected up to 128 interior knots')
    const knots = [start, ...via, end].map((p) => {
      if (!p || ![p.x, p.y, p.z].every(Number.isFinite)) throw RangeError('Invalid rail point')
      return new Vector3().copy(p)
    })
    let estimate = 0
    for (let i = 1; i < knots.length; i++) {
      const separation = knots[i].distanceTo(knots[i - 1])
      if (separation < 0.1) throw RangeError('Rail knots must be distinct and at least 0.1 m apart')
      estimate += separation
    }
    if (!Number.isFinite(estimate) || estimate > 2000) throw RangeError('Invalid rail length')
    const curve = via.length ? new CatmullRomCurve3(knots, false, 'centripetal') : null
    if (curve) curve.arcLengthDivisions = Math.max(200, Math.ceil(estimate * 16))
    const points = curve ? curve.getSpacedPoints(Math.ceil(curve.getLength() / chord)) : knots
    let length = 0
    const spans = points.slice(0, -1).map((start, i) => {
      const axis = new Vector3().subVectors(points[i + 1], start)
      const span = axis.length()
      if (span < 1e-6 || Math.abs(axis.y) > Math.hypot(axis.x, axis.z) * 0.5 + 1e-8)
        throw RangeError('Rail ' + id + ' needs at least 0.6 m of length and at most 50% grade')
      axis.normalize()
      const side = new Vector3(-axis.z, 0, axis.x).normalize()
      const normal = new Vector3().crossVectors(side, axis)
      const offset = length
      length += span
      return { start, axis, side, normal, length: span, offset }
    })
    if (length < 0.6)
      throw RangeError('Rail ' + id + ' needs at least 0.6 m of length and at most 50% grade')
    for (let i = 1; i < spans.length; i++) {
      if (spans[i - 1].axis.dot(spans[i].axis) < 0.975)
        throw RangeError('Rail bends too sharply. Spread the knots apart.')
    }
    return { id, spans, length }
  })
}
export type Track = ReturnType<typeof prepareRails>[number]

export function railFrame() {
  return { position: new Vector3(), axis: new Vector3(), normal: new Vector3(), side: new Vector3() }
}

/** Evaluate arc distance in either direction. Align the rider to the
 * blended tangent rather than turning in discrete steps at chord seams. */
export function sampleRail(track: Track, distance: number, out = railFrame()) {
  const { spans, length } = track
  const at = Math.max(0, Math.min(length, distance))
  let i = Math.min(spans.length - 1, Math.floor((at / length) * spans.length))
  while (i > 0 && spans[i].offset > at) i--
  while (i + 1 < spans.length && spans[i + 1].offset <= at) i++
  const s = spans[i],
    local = at - s.offset
  const k = local / s.length - 0.5
  out.position.copy(s.start).addScaledVector(s.axis, local)
  out.axis
    .copy(s.axis)
    .lerp(spans[i + Math.sign(k)]?.axis ?? s.axis, Math.abs(k))
    .normalize()
  out.side.set(-out.axis.z, 0, out.axis.x).normalize()
  out.normal.crossVectors(out.side, out.axis)
  return out
}

export function railSpans(tracks: Track[]) {
  return tracks.flatMap((rail) => rail.spans.map((span) => ({ ...span, id: rail.id, rail })))
}
export type Span = ReturnType<typeof railSpans>[number]
/** Apply end clearance only at physical ends. Allow a small overlap on
 * inside turns so the swept support cannot slip between two sample planes. */
export function onSpan(s: Span, distance: number, margin = 0.065) {
  const along = s.offset + distance
  return (
    distance >= -margin &&
    distance <= s.length + margin &&
    along >= inset &&
    along <= s.rail.length - inset
  )
}

export function createProbe(tracks: Track[]) {
  const spans = railSpans(tracks)
  const before = new Vector3(),
    after = new Vector3(),
    contact = new Vector3()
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
    for (const s of spans) {
      const { rail, side, normal, axis, start } = s
      if (rail.id === skip) continue
      if (speed < (rail.id === returning ? 0.42 * normal.y : 1.25)) continue
      const forward = velocity.x * side.z - velocity.z * side.x
      if (rail.id === guided ? Math.abs(forward) < 1.25 : Math.abs(forward) < alignment * speed) continue
      const a = before.subVectors(from, start).dot(normal) + hanger
      const b = after.subVectors(to, start).dot(normal) + hanger
      if (a < 0 || b > 0 || b >= a) continue
      const time = a / (a - b)
      contact.lerpVectors(before, after, time)
      const along = contact.dot(axis)
      const offset = contact.dot(side)
      if (!onSpan(s, along) || Math.abs(offset) > radius) continue
      if (
        best &&
        (time > best.time || (time === best.time && Math.abs(offset) >= Math.abs(best.offset)))
      )
        continue
      best = {
        rail,
        time,
        along: s.offset + along,
        offset,
        speed: rail.id === returning ? forward / normal.y : forward,
      }
    }
    return best
  }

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
    for (const s of spans) {
      const { id, side, normal, axis, start } = s
      if (speed < (id === returning ? 0.42 * normal.y : 1.25)) continue
      if (id === skip || Math.abs(velocity.x * side.z - velocity.z * side.x) < alignment * speed)
        continue
      const height = before.subVectors(position, start).dot(normal) + hanger
      const g = 7 * normal.y,
        v = velocity.dot(normal) - g * dt
      const discriminant = v * v + 4 * g * height
      if (discriminant < 0) continue
      const t = (v + Math.sqrt(discriminant)) / (2 * g)
      if (t < 0 || t >= nearest || t > 0.28) continue
      contact.copy(before).addScaledVector(velocity, t)
      contact.y -= 7 * t * (t + dt)
      if (onSpan(s, contact.dot(axis)) && Math.abs(contact.dot(side)) <= radius) nearest = t
    }
    return nearest
  }
  function impact(from: Vector3, to: Vector3) {
    for (const { rail, start, offset, side, axis, length } of spans) {
      before.subVectors(from, start)
      after.subVectors(to, start)
      const slope = Math.hypot(axis.x, axis.z)
      const along = (after.x * side.z - after.z * side.x) / slope
      const height = along * axis.y - after.y
      if (
        height < 0.1 ||
        height > 1.25 ||
        along < (offset === 0 ? -0.25 : -0.025) ||
        along > length + (offset + length === rail.length ? 0.25 : 0.025)
      )
        continue
      const prior = offset + (before.x * side.z - before.z * side.x) / slope
      if (
        Math.abs(after.dot(side)) <= 0.145 &&
        (Math.abs(before.dot(side)) > 0.145 || prior < -0.25 || prior > rail.length + 0.25)
      )
        return { side, sign: before.dot(side) < 0 ? -1 : 1 }
    }
  }
  return { catchRail, impact, approach }
}
