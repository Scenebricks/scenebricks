import RAPIER from '@dimforge/rapier3d-compat'
import { createHelicopter, type HelicopterInput } from './index'

export async function example() {
  await RAPIER.init()
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
  world.timestep = 1 / 120
  const helicopter = createHelicopter(world)
  return {
    world,
    helicopter,
    tick(input: HelicopterInput = {}) {
      helicopter.step(input)
      world.step()
      return helicopter.sync()
    },
    dispose() {
      helicopter.dispose()
      world.free()
    },
  }
}
