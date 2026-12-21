import RAPIER from '@dimforge/rapier3d-compat'
import { MathUtils } from 'three'
import { createJetSki, type JetSettings, type JetInput } from '../index'
export const gates = [
  [0, -18],
  [5, -44],
  [26, -66],
  [58, -61],
  [80, -33],
  [76, -3],
  [45, 17],
  [16, 19],
  [0, 1],
]
export const islands = [
  [38, -26, 18],
  [-21, -29, 11],
  [9, -87, 14],
  [81, -85, 16],
  [103, -28, 11],
  [78, 38, 16],
  [-19, 19, 10],
]
const dt = 1 / 120
export function createRun() {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
  world.timestep = dt
  for (const [x, z, radius] of islands)
    world.createCollider(RAPIER.ColliderDesc.cylinder(3, radius - 0.14).setTranslation(x, 0, z))
  for (const side of [-1, 1]) {
    world.createCollider(RAPIER.ColliderDesc.cuboid(1, 3, 86).setTranslation(40 + 85 * side, 0, -27))
    world.createCollider(RAPIER.ColliderDesc.cuboid(86, 3, 1).setTranslation(40, 0, -27 + 85 * side))
  }
  const ski = createJetSki(world)
  const s = ski.state
  const route = { gates: 0, replay: 'idle' as 'idle' | 'running' | 'done', distance: 18, angle: 0 }
  let elapsed = 0
  function target() {
    const [x, z] = gates[Math.min(route.gates, gates.length - 1)]
    const dx = s.position.x - x,
      dz = s.position.z - z
    route.distance = Math.hypot(dx, dz)
    const turn = s.heading - Math.atan2(dx, dz)
    route.angle = Math.atan2(Math.sin(turn), Math.cos(turn))
  }
  function guide(): JetInput {
    const release = (route.gates >= 4 && s.falls === 0) || s.mode === 'swim'
    const jump = s.jumps === 0 && s.speed >= 5 && route.gates === 0 && route.distance < 8
    const steer = MathUtils.clamp(route.angle * 2.6, -1, 1)
    return {
      drive: s.speed < (Math.abs(route.angle) > 0.43 ? 7.5 : 13) ? 1 : 0.31,
      steer,
      jump,
      release,
    }
  }
  function advance(seconds: number, input: JetInput = {}) {
    if (!Number.isFinite(seconds) || seconds < 0) throw RangeError('Invalid interval')
    if (Object.values(input).some(Boolean)) route.replay = 'idle'
    elapsed += Math.min(seconds, 0.25)
    while (elapsed + 1e-9 >= dt) {
      ski.step(route.replay === 'running' ? guide() : input)
      world.step()
      ski.sync()
      target()
      if (route.gates < gates.length && s.mode !== 'swim' && route.distance < 3.85) {
        route.gates++
        target()
        if (route.gates === gates.length && route.replay === 'running') route.replay = 'done'
      }
      elapsed -= dt
    }
  }
  function reset(replay = false) {
    ski.reset()
    elapsed = 0
    route.gates = 0
    route.replay = replay ? 'running' : 'idle'
    target()
  }
  function configure(patch: Partial<JetSettings>) {
    ski.configure(patch)
  }
  return {
    ski,
    world,
    route,
    advance,
    reset,
    configure,
    dispose() {
      ski.dispose()
      world.free()
    },
  }
}
