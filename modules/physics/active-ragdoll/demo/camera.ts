import * as T from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import type { createInput } from '../../../../packages/core/input'
import type { createSkateboard } from '../../../vehicles/skateboard'
import { createSkateChase } from '../../../vehicles/skateboard/chase'
import type { createActiveRagdoll } from '../index'

/** Follow the rider even when the deck rolls away. Only park geometry blocks the shot. */
export function followRider(
  camera: T.PerspectiveCamera,
  world: RAPIER.World,
  skeleton: T.Skeleton,
  input: ReturnType<typeof createInput>,
  board: ReturnType<typeof createSkateboard>['state'],
  fall: ReturnType<typeof createActiveRagdoll>['state'],
) {
  const target = new T.Vector3()
  const direction = new T.Vector3()
  const joint = new T.Vector3()
  const desired = new T.Vector3()
  const ray = new RAPIER.Ray(target, direction)
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  const travel = createSkateChase()
  let coast = 0,
    chase = 0,
    arc = 0,
    distance = 0

  function reset() {
    travel.reset()
    coast = chase = arc = distance = input.yaw = 0
    input.pitch = 0.095
  }
  function update(dt: number, approach: number | undefined, compact: boolean) {
    const riding = fall.phase === 'ride'
    const manual = approach === undefined && riding
    const heading = travel.follow(dt, board, manual ? input : undefined)
    // During the two pushes, dolly around to show the deck getting away from the skater.
    // Return to face the rider on recovery. A drag always adds to the shot.
    // Hold the chase view through the brief stop at the top of a rollback.
    coast = manual && board.speed > 0.4 ? 0.55 : Math.max(0, coast - dt)
    if (approach !== undefined && fall.phase !== 'rise') arc = Math.min(1, approach)
    else arc = Math.max(0, arc - dt * 0.72)
    chase = T.MathUtils.damp(chase, manual && coast > 0 ? 1 : 0, 2.4, dt)
    const angle = 2.43 + (reducedMotion.matches ? 0 : 1.72 * T.MathUtils.smoothstep(arc, 0, 1))
    const yaw = heading - input.yaw + T.MathUtils.lerp(angle, 0.14, chase)
    const pitch = T.MathUtils.clamp(input.pitch + chase * 0.18, 0.035, 1.23)
    const sin = Math.sin(yaw),
      cos = Math.cos(yaw)
    const focus = fall.focus
    // Fit the silhouette of the articulated body in portrait as well as landscape.
    let left = 0,
      right = 0,
      bottom = 0,
      top = 0
    for (const bone of skeleton.bones) {
      joint.setFromMatrixPosition(bone.matrixWorld).sub(focus)
      const radius = bone.name === 'head' ? 0.39 : 0.16
      const side = joint.x * cos + joint.z * sin
      left = Math.min(left, side - radius)
      right = Math.max(right, side + radius)
      bottom = Math.min(bottom, joint.y - radius)
      top = Math.max(top, joint.y + radius)
    }
    // On a short phone viewport keep the face above/right of the left thumbstick.
    const clearance =
      compact && camera.aspect < 1.65 ? 0.22 * T.MathUtils.smoothstep(right - left, 1.2, 1.9) : 0
    const side = (left + right) / 2 - clearance
    desired.set(focus.x + cos * side, focus.y + (top + bottom) / 2, focus.z + sin * side)
    if (riding) desired.y = board.position.y + 0.985
    if (compact) desired.y -= 0.225
    const framing = Math.max(1.87, top - bottom, (right - left + 0.14) / camera.aspect)
    const wanted = framing * (compact ? 1.69 : 1.42) + chase * 1.45
    // Move with the skater; damp vertical bounces and avoid zooming on every joint swing.
    if (distance) {
      desired.y = T.MathUtils.damp(target.y, desired.y, 15, dt)
      distance = T.MathUtils.damp(distance, wanted, wanted > distance ? 9 : 3, dt)
    } else distance = wanted
    target.copy(desired)
    let range = distance
    for (let angle = pitch; ; angle = Math.min(angle + 0.22, 1.33)) {
      direction.set(-sin * Math.cos(angle), Math.sin(angle), cos * Math.cos(angle))
      const hit = world.castRay(ray, distance, true, RAPIER.QueryFilterFlags.ONLY_FIXED)
      if (!hit) break
      if (hit.timeOfImpact > distance * 0.85 || angle >= 1.33) {
        range = Math.max(0.45, hit.timeOfImpact - 0.13)
        break
      }
    }
    camera.position.copy(target).addScaledVector(direction, range)
    camera.lookAt(target)
  }
  return {
    reset,
    update,
    get heading() {
      return Math.atan2(-direction.x, direction.z)
    },
  }
}
