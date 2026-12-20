import { createAirSpin } from './index'

// Replace this plain pivot with a Three.js Group between the travel and deck transforms.
const pivot = { rotation: { y: 0 } }
const spin = createAirSpin()
spin.select(-180)
spin.launch(0.6)
for (let tick = 0; tick < 72; tick++) {
  if (tick === 24) spin.anticipate(0.4)
  pivot.rotation.y = -spin.advance(1 / 120).yaw
}
// Supply actual ground or rail contact from the host.
pivot.rotation.y = -spin.land().yaw
console.log(spin.state.switched, spin.state.landed)
spin.dispose()
