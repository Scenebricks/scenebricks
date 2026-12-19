import { createController } from '../../movement/third-person/index'
import { createWallClimb } from './index'

export async function example() {
  const level = {
    spawn: { x: 0, y: 0, z: 1 },
    boxes: [
      { center: { x: 0, y: -0.5, z: 0 }, size: { x: 12, y: 1, z: 12 } },
      { center: { x: 0, y: 1.6, z: -2 }, size: { x: 6, y: 3.2, z: 4 }, climbable: true },
    ],
  }
  const system = createWallClimb({ climbSpeed: 3 })
  const actor = await createController(level, {}, [system])
  return actor // Feed actor.advance(seconds, actions), then actor.dispose() on teardown.
}
