import * as T from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import type { createInput } from '../../../../packages/core/input'
import type { createSkateboard } from '../../skateboard'
import type { FallState } from '../../../physics/active-ragdoll'
import type { GrindState } from '../index'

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
  let heading = 0,
    shot = 0,
    init = true,
    arc = 0,
    approach = 0,
    lift = 0
  function reset() {
    heading = input.yaw = input.pitch = shot = arc = approach = lift = 0
    init = true
  }
  function follow(dt: number, preview: number | undefined, capture: boolean) {
    const small = compact.matches && camera.aspect < 1.5
    const delta = board.heading - heading
    heading += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-dt * 9))
    const blend = init ? 1 : 1 - Math.exp(-dt * 4.5)
    const p = board.position
    const close = state.phase === 'grind' || state.phase === 'bail'
    shot = lerp(shot, preview !== undefined || capture ? 1 : 0, blend)
    approach = lerp(approach, close ? 1 : 0, blend)
    lift = lerp(lift, state.phase === 'bail' ? 0.32 : 0, blend)
    if (preview !== undefined) arc = reduced.matches ? 0.78 : smoothstep(preview, 0.25, 4.75)
    const orbit = capture ? 2.21 : 1.21 + 1.33 * arc
    const manual = 0.33 + 0.32 * (1 - smoothstep(board.speed, 0, 4)) + 0.53 * approach
    const yaw = heading - input.yaw + lerp(manual, orbit, shot)
    const pitch = clamp(
      input.pitch + lerp(0.41 - approach * 0.2, 0.18 - arc * 0.12, shot) + lift,
      0.035,
      1.22,
    )
    const distance = Math.max(
      lerp(4.4 - approach * 0.65, capture ? 3.3 : 3.55, shot) + (small ? 0.58 : 0),
      2.85 / camera.aspect,
    )
    desired.copy(p)
    desired.y += 0.87 - shot * 0.1
    if (capture) desired.y = p.y + 0.685
    if (state.phase === 'bail') desired.copy(fall.focus)
    // Leave room for the meter above and touch controls below.
    if (!capture && (preview !== undefined || close)) desired.y += 0.135
    if (small) desired.y -= 0.035
    target.lerp(desired, init ? 1 : 1 - Math.exp(-dt * 14))
    offset.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
    const obstacle = world.castRay(ray, distance, true, RAPIER.QueryFilterFlags.ONLY_FIXED)
    camera.position
      .copy(target)
      .addScaledVector(offset, obstacle ? Math.max(0.4, obstacle.timeOfImpact - 0.14) : distance)
    camera.lookAt(target)
    init = false
  }
  return { reset, follow }
}
