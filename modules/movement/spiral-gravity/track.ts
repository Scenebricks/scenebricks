import { Matrix4, Quaternion, Vector3 } from 'three'

/** Dimensions in metres. Pitch is the axial separation of consecutive turns. */
export const trackDefaults = { radius: 8.5, pitch: 14, width: 5, turns: 2, lead: 12 }
export type SpiralShape = typeof trackDefaults

function frame() {
  return {
    position: new Vector3(),
    up: new Vector3(),
    forward: new Vector3(),
    right: new Vector3(),
    rotation: new Quaternion(),
    angle: 0,
  }
}
export type SpiralFrame = ReturnType<typeof frame>

/** Roll a rectangular strip onto a cylinder. Using unrolled coordinates keeps
 * distance and lane orthogonal even at the seams with the flat approach. */
export function createSpiralTrack(options: Partial<SpiralShape> = {}) {
  const { radius, pitch, width, turns, lead } = { ...trackDefaults, ...options }
  if (
    ![radius, pitch, width, turns, lead].every(Number.isFinite) ||
    radius < 6 ||
    radius > 100 ||
    width < 2 ||
    width > 12 ||
    pitch < width * 1.6 ||
    pitch > 40 ||
    !Number.isInteger(turns) ||
    turns < 1 ||
    turns > 8 ||
    lead < width ||
    lead > 60
  )
    throw new RangeError('Invalid spiral dimensions or insufficient clearance between turns')
  const arc = radius * Math.PI * 2
  const perTurn = Math.hypot(arc, pitch)
  const length = perTurn * turns + 2 * lead
  const radial = arc / perTurn
  const axial = pitch / perTurn
  const basis = new Matrix4()
  const back = new Vector3()

  function sample(distance: number, lane = 0, out = frame()) {
    if (!Number.isFinite(distance) || !Number.isFinite(lane))
      throw new RangeError('Invalid track coordinates')
    const s = distance - lead
    const u = s * radial - lane * axial
    const bend = Math.max(0, Math.min(arc * turns, u))
    const angle = bend / radius
    const sin = Math.sin(angle),
      cos = Math.cos(angle)
    out.angle = angle
    out.position.set(s * axial + lane * radial, radius * (1 - cos), bend - u - radius * sin)
    out.up.set(0, cos, sin)
    out.forward.set(axial, radial * sin, -radial * cos)
    out.right.set(radial, -axial * sin, axial * cos)
    basis.makeBasis(out.right, out.up, back.copy(out.forward).negate())
    out.rotation.setFromRotationMatrix(basis)
    return out
  }
  return Object.freeze({ radius, pitch, width, turns, lead, perTurn, length, sample })
}
export type SpiralTrack = ReturnType<typeof createSpiralTrack>
