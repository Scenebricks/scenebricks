import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { createExcavator, type ExcavatorInput } from './index'
import { createSoil } from './soil'

export async function example() {
  await RAPIER.init()
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
  world.timestep = 1 / 120
  world.createCollider(RAPIER.ColliderDesc.cuboid(12, 0.1, 12).setTranslation(0, -0.1, 0))
  const machine = createExcavator(world)
  const soil = createSoil(new Vector3(0, 0, -5.85))
  world.step()
  return {
    machine,
    soil,
    // Lower for 72 ticks, curl for 168, then raise for 108.
    tick(input: ExcavatorInput) {
      machine.step(input, soil)
      world.step()
      return machine.state
    },
    reset() {
      machine.reset()
      soil.reset()
      world.step()
    },
    dispose() {
      machine.dispose()
      world.free()
    },
  }
}
