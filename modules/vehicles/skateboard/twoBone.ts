import { Vector3 } from 'three'

function finite(v: Vector3) {
  return Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z)
}

/**
 * Solve a fixed-length arm or leg in one coordinate space. The pole is a
 * direction from the origin toward the preferred elbow or knee. Supply two
 * distinct output vectors. False means the tip was clamped to the reach limits.
 */
export function createTwoBoneIK(upper: number, lower: number) {
  const far = upper + lower
  const near = Math.abs(upper - lower)
  if (!(upper > 0 && lower > 0 && Number.isFinite(far)))
    throw new RangeError('Bone lengths must be positive and finite')

  const axis = new Vector3()
  const bend = new Vector3()
  return function solve(
    origin: Vector3,
    target: Vector3,
    poleDirection: Vector3,
    jointOut: Vector3,
    tipOut: Vector3,
  ): boolean {
    if (!finite(origin) || !finite(target) || !finite(poleDirection))
      throw new RangeError('IK inputs must be finite')
    if (
      jointOut === tipOut ||
      jointOut === origin ||
      jointOut === target ||
      jointOut === poleDirection ||
      tipOut === origin ||
      tipOut === target ||
      tipOut === poleDirection
    )
      throw new Error('IK outputs must be separate from each other and the inputs')

    axis.subVectors(target, origin)
    const distance = Math.hypot(axis.x, axis.y, axis.z)
    if (!Number.isFinite(distance)) throw new RangeError('IK distance exceeds numeric range')
    const p = Math.max(Math.abs(poleDirection.x), Math.abs(poleDirection.y), Math.abs(poleDirection.z))
    if (p) bend.set(poleDirection.x / p, poleDirection.y / p, poleDirection.z / p)
    else bend.set(1, 0, 0)

    // Fully folded. With no target axis, point the first bone along the pole.
    if (distance === 0) {
      bend.normalize()
      jointOut.copy(origin).addScaledVector(bend, upper)
      if (near === 0) tipOut.copy(target)
      else tipOut.copy(origin).addScaledVector(bend, upper - lower)
      return near === 0
    }

    axis.set(axis.x / distance, axis.y / distance, axis.z / distance)
    const reach = Math.min(far, Math.max(near, distance))
    const reachable = reach === distance
    if (reachable) tipOut.copy(target)
    else tipOut.copy(origin).addScaledVector(axis, reach)

    // The double cross projects the pole onto the plane perpendicular to the
    // target line. A parallel pole uses a fixed basis, independent of pose history.
    bend.cross(axis)
    if (bend.lengthSq() < 1e-24) {
      if (Math.abs(axis.x) < 0.8) bend.set(1, 0, 0)
      else bend.set(0, 1, 0)
      bend.cross(axis)
    }
    bend.crossVectors(axis, bend).normalize()

    // Factored law of cosines. The radius goes to zero at either reach limit
    // without subtracting two nearly equal squared lengths.
    const ratio = (upper - lower) / reach
    const along = reach * 0.5 + ratio * (far * 0.5)
    const radius =
      Math.sqrt((far - reach) * 0.5) *
      Math.sqrt(far * 0.5 + reach * 0.5) *
      Math.sqrt(((reach - near) / reach) * (1 + Math.abs(ratio)))
    jointOut.copy(origin).addScaledVector(axis, along).addScaledVector(bend, radius)
    return reachable
  }
}
