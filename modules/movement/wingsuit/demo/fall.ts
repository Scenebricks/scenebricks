import type { Vector3 } from 'three'
import { createFlightCrash } from '../crash'
import type { FloorAt } from '../index'
import type { createPilot } from './pilot'

/** The fjord surface is at sea level. Keep the suit fabric and lines
 * out of the rig while the ragdoll owns the pose. */
export function createFall(pilot: ReturnType<typeof createPilot>, floorAt: FloorAt) {
  const crash = createFlightCrash(floorAt, 0)
  const { state } = crash
  const { tail } = pilot.rig
  const start = tail.quaternion.clone()
  function begin(velocity: Vector3) {
    reset()
    crash.begin({ root: pilot.root, ...pilot.rig }, velocity)
    start.copy(tail.quaternion)
    pilot.crashMode(true)
  }
  function advance(seconds: number) {
    crash.advance(seconds)
    if (!state.active) return
    const { time } = state
    tail.quaternion.copy(start)
    tail.rotateX(-0.85 * Math.sin(10 * time) * Math.exp(-time * 1.4))
  }
  function reset() {
    if (!state.active) return
    crash.reset()
    tail.quaternion.copy(start)
    pilot.crashMode(false)
  }
  function dispose() {
    reset()
    crash.dispose()
  }
  return { begin, advance, reset, dispose, state }
}
