import { createController } from '../../movement/third-person/index'
import { createSwimming } from './index'

export async function example() {
  const level = {
    spawn: { x: 0, y: 1, z: 2 },
    boxes: [{ center: { x: 0, y: -4, z: 0 }, size: { x: 16, y: 1, z: 16 } }],
    water: [{ center: { x: 0, y: -1.75, z: 0 }, size: { x: 16, y: 3.5, z: 16 } }],
  }
  const system = createSwimming({ swimSpeed: 4.5, buoyancy: 16 })
  const actor = await createController(level, {}, [system])
  return actor // Feed actor.advance(seconds, actions), then actor.dispose() on teardown.
}
