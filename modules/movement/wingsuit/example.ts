import RAPIER from '@dimforge/rapier3d-compat'
import { Group, Vector3 } from 'three'
import { createWingsuit } from './index'

await RAPIER.init()
const pilot = new Group() // Attach a prone model facing local -Z with its back toward +Y.
const flight = createWingsuit({ glideRatio: 3.3 }, () => 0, { position: new Vector3(0, 300, 0) })
for (let i = 0; i < 300; i++) {
  const state = flight.advance(1 / 60, {
    launch: i === 0,
    right: i < 90 ? 0.5 : 0,
    dive: i < 120 ? 0.6 : i < 180 ? -0.9 : 0,
  })
  pilot.position.copy(state.position)
  pilot.quaternion.copy(state.rotation)
}
console.log(flight.state.speed, flight.state.clearance)
flight.dispose()
