type Point = { x: number; z: number }

/** Evaluate a successful touchdown on the horizontal plane. No renderer, course or physics required. */
export function scoreLanding(point: Point, center: Point, radius: number) {
  if (![point.x, point.z, center.x, center.z, radius].every(Number.isFinite) || radius <= 0)
    throw RangeError('Expected finite landing coordinates and a positive target radius')
  const distance = Math.hypot(point.x - center.x, point.z - center.z)
  const inside = distance <= radius
  const points = inside ? Math.max(1, Math.round(100 * Math.min(1, (1 - distance / radius) / 0.95))) : 0
  return { distance, inside, points }
}
