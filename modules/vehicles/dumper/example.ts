import RAPIER from '@dimforge/rapier3d-compat'
import { createDumper, type DumperInput } from './index'
import { createPayload } from './payload'

export async function example() {
  await RAPIER.init()
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
  world.timestep = 1 / 120
  world.createCollider(RAPIER.ColliderDesc.cuboid(40, 0.1, 40).setTranslation(0, -0.1, 0))
  const truck = createDumper(world)
  const load = createPayload(world, truck.state.position, truck.state.heading)
  world.step()
  return {
    truck,
    load,
    tick(input: DumperInput) {
      truck.step(input)
      world.step()
      return load.bodies.filter((b) => truck.inBed(b.translation())).length
    },
    reset() {
      truck.reset()
      load.reset()
      world.step()
    },
    dispose() {
      truck.dispose()
      load.dispose()
      world.free()
    },
  }
}
