import { Vector3 } from 'three'
import { createParachute } from './index'

const skydiver = createParachute(() => 0)
skydiver.jump(new Vector3(0, 560, 0), new Vector3(2.5, 1, -31))

// Replace the scripted pull with a button or key press in your host.
for (let frame = 0; frame < 3600; frame++) {
  if (frame === 750) skydiver.deploy()
  const s = skydiver.advance(1 / 60, { right: 0, dive: skydiver.state.clearance < 5 ? -1 : 0 })
  // Copy s.position to your model and use s.inflation to animate its canopy.
  if (s.phase === 'landed' || s.phase === 'crash') break
}
console.log(skydiver.state.phase, skydiver.state.position)
skydiver.reset()
