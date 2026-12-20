import RAPIER from '@dimforge/rapier3d-compat'
import { Group } from 'three'
import { createSpiralTrack, createSpiralGravity } from './index'

await RAPIER.init()
const track = createSpiralTrack({ radius: 8.5, pitch: 14, width: 5, turns: 2, lead: 12 })
const runner = createSpiralGravity(track, { gravity: 22 })
const actor = new Group() // Place the model's feet at the group origin, facing local -Z.
runner.reset(track.lead + track.perTurn / 2)
for (let n = 0; n < 90; n++) {
  const state = runner.advance(1 / 60, { forward: 1, jump: n === 0 })
  actor.position.copy(state.position)
  actor.quaternion.copy(state.rotation)
}
console.log(runner.state.landings, runner.state.gravity)
runner.dispose()
