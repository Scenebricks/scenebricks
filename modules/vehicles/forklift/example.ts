import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { createForklift, type ForkliftInput } from './index'
import { createCargo } from './cargo'

export async function example() {
  await RAPIER.init()
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
  world.timestep = 1 / 120
  world.createCollider(RAPIER.ColliderDesc.cuboid(12, 0.1, 12).setTranslation(0, -0.1, 0))
  const truck = createForklift(world, { speed: 3 }, { position: new Vector3(0, 0, 1.68) })
  const pallet = createCargo(world, new Vector3(0, 0.002, 0.35))
  world.step()
  return {
    // The tines start inside the pallet. Supply {lift:1} to raise it.
    tick(input: ForkliftInput) {
      truck.step(input)
      world.step()
      return {
        state: truck.state,
        loaded: truck.supported().includes(pallet.body),
        cargo: pallet.body.translation(),
      }
    },
    dispose() {
      truck.dispose()
      pallet.dispose()
      world.free()
    },
  }
}
