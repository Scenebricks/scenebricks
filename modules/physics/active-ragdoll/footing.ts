import { type Bone, type Skeleton, MathUtils, Quaternion, Vector3 } from 'three'

/**
 * Local joint blends can sweep a boot through the ground while a prone
 * character tucks its knees. Limit each segment's downward angle against
 * the landing plane, starting at the hips. This preserves bone lengths.
 */
export function createFooting(rig: Skeleton) {
  const bone = (name: string) => rig.getBoneByName(name)!
  const legs = ['front', 'rear'].map((side) => ({
    thigh: bone('thigh_' + side),
    shin: bone('shin_' + side),
    foot: bone('foot_' + side),
  }))
  const point = new Vector3()
  const direction = new Vector3()
  const axis = new Vector3()
  const rotation = new Quaternion()
  const inverse = new Quaternion()

  function constrain(
    pivot: Bone,
    end: Bone,
    plane: Vector3,
    normal: Vector3,
    radius: number,
    weight: number,
  ) {
    pivot.getWorldPosition(point)
    const height = point.sub(plane).dot(normal)
    direction.copy(end.position).applyQuaternion(pivot.getWorldQuaternion(rotation))
    const projection = direction.dot(normal)
    if (height + projection >= radius) return
    const length = direction.length()
    axis.crossVectors(direction, normal)
    if (axis.lengthSq() < 1e-10) axis.set(1, 0, 0).applyQuaternion(rotation)
    const current = Math.asin(MathUtils.clamp(projection / length, -1, 1))
    const limit = Math.asin(MathUtils.clamp((radius - height) / length, -1, 1))
    pivot.parent!.getWorldQuaternion(inverse).invert()
    axis.normalize().applyQuaternion(inverse)
    pivot.quaternion.premultiply(rotation.setFromAxisAngle(axis, (limit - current) * weight))
  }
  return (plane: Vector3, normal: Vector3, t: number) => {
    if (t <= 0 || t >= 1) return
    const weight = MathUtils.smoothstep(t, 0, 0.05) * (1 - MathUtils.smoothstep(t, 0.94, 1))
    // Clear the knee pads and toe boxes as the boots turn across the deck.
    const arc = 4 * t * (1 - t)
    for (const leg of legs) {
      constrain(leg.thigh, leg.shin, plane, normal, 0.145 + 0.06 * arc, weight)
      constrain(leg.shin, leg.foot, plane, normal, 0.16 + 0.113 * arc, weight)
    }
  }
}
