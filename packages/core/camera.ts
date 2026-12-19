import { Box3, Ray, Vector3, type PerspectiveCamera } from 'three'
import { finite, type Level, type State } from './runtime'

/** Exponential follow with a sight line clipped against the level's oriented boxes. */
export function createCamera(camera: PerspectiveCamera, distance = 5, height = 1.5) {
  if (finite(distance, 'distance') <= 0) throw new RangeError('Expected a positive distance')
  const focus = new Vector3(),
    target = new Vector3(),
    direction = new Vector3()
  const center = new Vector3(),
    hit = new Vector3(),
    size = new Vector3()
  const ray = new Ray(),
    bounds = new Box3(),
    axis = new Vector3(1, 0, 0)
  let initialized = false,
    boom = distance
  return {
    reset() {
      initialized = false
    },
    update(dt: number, state: State, yaw: number, pitch: number, level: Level) {
      target.copy(state.position).y += height
      const smooth = 1 - Math.exp(-18 * dt)
      focus.lerp(target, initialized ? smooth : 1)
      const horizontal = Math.cos(pitch)
      direction.set(Math.sin(yaw) * horizontal, Math.sin(pitch), Math.cos(yaw) * horizontal)
      let length = distance
      for (const box of level.boxes) {
        const angle = -(box.rotationX ?? 0)
        center.copy(box.center)
        size.copy(box.size)
        ray.origin.copy(focus).sub(center).applyAxisAngle(axis, angle)
        ray.direction.copy(direction).applyAxisAngle(axis, angle)
        bounds.min.copy(size).multiplyScalar(-0.5)
        bounds.max.copy(size).multiplyScalar(0.5)
        if (ray.intersectBox(bounds, hit)) {
          length = Math.min(length, Math.max(0.16, ray.origin.distanceTo(hit) - 0.18))
        }
      }
      boom = initialized && boom < length ? boom + (length - boom) * smooth : length
      camera.position.copy(focus).addScaledVector(direction, boom)
      camera.lookAt(focus)
      initialized = true
    },
  }
}
