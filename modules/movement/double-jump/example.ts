import { createController } from '../../movement/third-person/index'
import { createDoubleJump } from './index'

export async function example() {
  const level = {
    spawn: { x: 0, y: 0, z: 0 },
    boxes: [{ center: { x: 0, y: -0.5, z: 0 }, size: { x: 10, y: 1, z: 10 } }],
  }
  const system = createDoubleJump({ jumpCount: 2, jumpHeight: 1.65 })
  const actor = await createController(level, {}, [system])
  return actor // Feed actor.advance(seconds, actions), then actor.dispose() on teardown.
}
