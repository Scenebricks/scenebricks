import * as T from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import type { createInput } from '../../../../packages/core/input'
import type { createSkateboard } from '../../skateboard'
import { createSkateChase } from '../../skateboard/chase'
import type { FallState } from '../../../physics/active-ragdoll'
import type { GrindState } from '../index'
import { liftSign, moves } from '../tricks'

export function grindCamera(
  camera: T.PerspectiveCamera,
  world: RAPIER.World,
  input: ReturnType<typeof createInput>,
  board: ReturnType<typeof createSkateboard>['state'],
  state: GrindState,
  fall: FallState,
) {
  const compact = matchMedia('(any-pointer: coarse)')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const target = new T.Vector3(),
    desired = new T.Vector3(),
    offset = new T.Vector3()
  const ray = new RAPIER.Ray(target, offset)
  const { smoothstep, lerp, clamp } = T.MathUtils
  const chase = createSkateChase()
  let shot = 0,
    init = true,
    arc = 0,
    approach = 0,
    nose = 0,
    side = 0,
    lift = 0
  function reset() {
    chase.reset()
    input.yaw = input.pitch = shot = arc = approach = lift = 0
    init = true
  }
  function follow(dt: number, preview: number | undefined, capture: boolean) {
    const small = compact.matches && camera.aspect < 1.5
    const free = preview === undefined && !capture && state.phase === 'ride'
    const heading = chase.follow(dt, board, free ? input : undefined)
    const blend = init ? 1 : 1 - Math.exp(-dt * 4.5)
    const p = board.position
    const hop = state.exit === 'pop' && !board.grounded
    const close = state.phase === 'grind' || state.phase === 'bail' || hop
    shot = lerp(shot, preview !== undefined || capture ? 1 : 0, blend)
    approach = lerp(approach, close ? 1 : 0, blend)
    // Keep the horizon steady on a hop. Ease to the next contact side
    // once committed instead of swinging past the default stance in flight.
    if (!hop || state.armed) {
      nose = lerp(nose, moves[state.trick].across ? 1 : 0, blend)
      side = lerp(side, liftSign(state), blend)
    }
    lift = lerp(lift, state.phase === 'bail' ? 0.32 : 0, blend)
    if (preview !== undefined) arc = reduced.matches ? 0.78 : smoothstep(preview, 0.25, 4.75)
    const orbit = capture ? 2.21 : 1.21 + 1.33 * arc
    const manual = 0.33 + 0.32 * (1 - smoothstep(board.speed, 0, 4)) + 0.53 * approach
    // Keep the entire noseslide in a trailing shot, including replay takeover.
    // Look just past the raised tail so the contact and deck angle stay readable.
    // Start above the quarter pipe behind the rider and ease down to rail height.
    const bank = smoothstep(p.z, 13.5, 17.5) * (1 - smoothstep(Math.abs(p.x), 1, 5))
    const curves = smoothstep(p.x, 4, 7) * (1 - smoothstep(p.x, 14, 16)) * smoothstep(p.z, -6, 0)
    const street = (1 - approach) * (1 - shot)
    const broad = curves + street * (1 - curves)
    const trail = lerp(lerp(manual, orbit, shot), (0.165 + 0.14 * bank) * side, nose)
    const carve = smoothstep(board.speed, 0, 5) * (1 - approach) * (1 - shot)
    const aerial = reduced.matches ? 0 : chase.aerial
    const reveal = aerial * 0.23 * lerp(1, -1, Math.max(0, -side) * nose)
    const yaw =
      heading - input.yaw + lerp(trail - 0.31 * street * curves, board.lean * 0.1, carve * 0.75) + reveal
    const orbitPitch = lerp(0.41 - approach * 0.2, 0.18 - arc * 0.12, shot)
    const pitch = clamp(
      input.pitch +
        lerp(orbitPitch, 0.38 + 0.19 * bank - 0.24 * approach, nose) +
        lift +
        aerial * 0.08 -
        street * 0.122,
      0.035,
      1.22,
    )
    const orbitRadius = lerp(4.4 - approach * 0.65, capture ? 3.3 : 3.55, shot)
    const distance =
      (capture ? 0 : broad * 1.1) +
      Math.max(
        lerp(orbitRadius, 4.4 - approach * (capture ? 1.04 : 1.29), nose) + (small ? 0.95 : 0),
        (2.85 + nose * 0.36) / camera.aspect,
      )
    desired.copy(p)
    const framing = nose * approach * side * (small ? 0.235 : 0.17)
    desired.x -= Math.cos(heading) * framing
    desired.z -= Math.sin(heading) * framing
    desired.y += lerp(0.87 - shot * 0.1, 0.87, nose)
    if (capture) desired.y = p.y + lerp(0.805, 0.76, nose)
    if (state.phase === 'bail') desired.copy(fall.focus)
    // Leave room for the meter above and touch controls below.
    if (!capture && (preview !== undefined || close)) desired.y += 0.135 * (1 - nose)
    if (!capture) desired.y += (small ? 0.23 : 0.12) * broad
    target.lerp(desired, init ? 1 : 1 - Math.exp(-dt * 14))
    offset.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
    const obstacle = world.castRay(ray, distance, true, RAPIER.QueryFilterFlags.ONLY_FIXED)
    camera.position
      .copy(target)
      .addScaledVector(offset, obstacle ? Math.max(0.4, obstacle.timeOfImpact - 0.14) : distance)
    camera.lookAt(target)
    init = false
  }
  return {
    reset,
    follow,
    get heading() {
      return Math.atan2(-offset.x, offset.z)
    },
  }
}
