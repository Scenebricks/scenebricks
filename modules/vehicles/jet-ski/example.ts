import RAPIER from '@dimforge/rapier3d-compat'
import { createJetSki, type JetInput } from './index'

export async function example() {
  await RAPIER.init()
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
  world.timestep = 1 / 120
  const ski = createJetSki(world)
  return {
    ski,
    tick(input: JetInput = {}) {
      ski.step(input)
      world.step()
      return ski.sync()
    },
    reset: ski.reset,
    dispose() {
      ski.dispose()
      world.free()
    },
  }
}
