/** Bottom centre, dimensions in metres. X runs along the coping.
 * Signed distance s follows the surface from the centre towards +Z. */
export const dimensions = { x: 0, y: 0, z: 0, flat: 14, radius: 5, vert: 0.55, width: 22, deck: 2.5 }
export type PipeDimensions = typeof dimensions
export type PipeProfile = ReturnType<typeof createProfile>

export function createProfile(options: Partial<PipeDimensions> = {}) {
  const p = { ...dimensions, ...options }
  for (const [k, v] of Object.entries(p)) {
    if (!Object.hasOwn(dimensions, k) || !Number.isFinite(v)) throw RangeError('Invalid dimension ' + k)
  }
  if (
    p.flat < 4 ||
    p.width < 4 ||
    p.radius < 2 ||
    p.vert < 0 ||
    p.deck < 0.4 ||
    Math.max(p.width, p.flat, p.radius, p.vert, p.deck) > 120
  )
    throw RangeError('Invalid halfpipe dimensions')
  const half = p.flat / 2
  const arc = (p.radius * Math.PI) / 2
  const edge = half + arc + p.vert
  const lip = p.radius + p.vert
  function sample(s: number) {
    if (!Number.isFinite(s)) throw RangeError('Expected finite distance')
    const side = Math.sign(s)
    const distance = Math.max(0, Math.abs(s) - half)
    const pitch = (side * Math.min(distance, arc)) / p.radius
    const y = p.radius * (1 - Math.cos(pitch)) + Math.max(0, distance - arc)
    const z = side * Math.min(Math.abs(s), half) + p.radius * Math.sin(pitch)
    return { y, z, pitch }
  }
  return Object.freeze({ ...p, half, arc, edge, lip, sample })
}
