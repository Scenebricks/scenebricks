import { createController } from '../../movement/third-person/index'
import { createRopeSwing } from './index'

export async function example() {
  const level = {
    spawn: { x: 0, y: 3.2, z: -6 },
    boxes: [{ center: { x: 0, y: 1.6, z: -5 }, size: { x: 6, y: 3.2, z: 8 } }],
    anchors: [{ x: 0, y: 10.5, z: -14 }],
  }
  const system = createRopeSwing({ ropeLength: 8, damping: 0.12 })
  const actor = await createController(level, {}, [system])
  return actor // Feed actor.advance(seconds, actions), then actor.dispose() on teardown.
}
