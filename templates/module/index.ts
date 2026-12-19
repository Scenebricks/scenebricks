import type { Object3D } from 'three'

export function advance(target: Object3D, seconds: number, speed = 1) {
  if (!Number.isFinite(seconds) || seconds < 0 || !Number.isFinite(speed)) {
    throw new RangeError('Use a finite speed and nonnegative frame interval')
  }
  target.rotation.y += seconds * speed
}
