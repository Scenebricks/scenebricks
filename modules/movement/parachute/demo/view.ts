import * as T from 'three'
import type { FloorAt } from '../index'
import type { createPilot } from './pilot'
import type { createFall } from './fall'
import { type Jump, door } from './jump'

const { lerp, clamp, smootherstep: ease } = T.MathUtils
const halfPi = Math.PI / 2

/** The door shot follows the departing plane before settling behind the jumper. */
export function createView(
  camera: T.PerspectiveCamera,
  pilot: ReturnType<typeof createPilot>,
  fall: ReturnType<typeof createFall>,
  floor: FloorAt,
  run: Jump,
  capture: boolean,
) {
  const { root } = pilot
  const { state: s } = run
  const look = new T.Vector3()
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let end = 0
  function reset() {
    end = 0
    fall.reset()
  }
  function update(clock: number, dt: number, input: { pitch: number; yaw: number }) {
    const { time, phase, sinceDeploy: pull, inflation, bank, heading, dive } = s
    const ready = phase === 'packed',
      landed = phase === 'landed',
      crash = phase === 'crash'
    if (run.done()) end += dt
    const exit = ease(time, 0.035, 1.06)
    const reach = ease(pull, 0, 0.17) * (1 - ease(pull, 0.18, 0.44))
    const up = ease(inflation, 0.03, 0.93)
    const fold = landed ? ease(end, 0.18, 1.48) : 0
    const crouch = ready
      ? 0.11
      : landed
        ? Math.sin(Math.PI * clamp(end / 0.75, 0, 1))
        : Math.sin(Math.PI * clamp(time / 0.4, 0, 1)) * 0.45
    const stand = 1 - exit * (1 - up)
    if (!fall.state.active) {
      pilot.pose(clock, bank, dive, s.velocity.length(), {
        exit,
        pull: reach,
        upright: stand,
        canopy: inflation * (1 - fold),
        crouch,
      })
      root.position.copy(ready ? door : s.position)
      if (ready || landed) root.position.y += pilot.bootHeight - 1
      const tilt = -0.12 - 0.33 * dive + 0.08 * Math.sin(3.1 * clock) * (reduced.matches ? 0 : 1)
      root.rotation.set(
        lerp(tilt, halfPi, stand),
        lerp(-halfPi, -heading, ease(time, 0.08, 1.8)),
        -bank * (1 - fold),
        'YXZ',
      )
      if (crash) fall.begin(s.impactVelocity)
    } else fall.advance(dt)

    const away = ease(time, 0, reduced.matches ? 0.7 : 2.8)
    const down = ease(time, reduced.matches ? 0 : 1.34, reduced.matches ? 0.9 : 4.2)
    const canopy = ease(inflation, 0.01, 0.88)
    const zoom = landed ? ease(end, 0.5, 2.35) : 0
    let angle =
      lerp(-1.03, heading, away) + input.yaw + canopy * (0.28 + zoom * (reduced.matches ? 0 : 2.34))
    let elevation =
      input.pitch -
      0.26 +
      lerp(0.17, 1.1, down) -
      (reduced.matches ? 0 : Math.sin(Math.PI * away) * 0.31)
    elevation = lerp(elevation, input.pitch + 0.26 + 0.17 * zoom, canopy)
    let length = lerp(5.13, 4.55, away) + (reduced.matches ? 0 : Math.sin(Math.PI * away) * 1.6)
    length = lerp(length, lerp(12.3, 4.3, zoom), canopy)
    let height = lerp(0.34, lerp(1.24, 0.05, zoom), canopy)
    let fov = lerp(43, 57, away) + 8 * Math.max(0, dive) * (1 - canopy)
    if (crash) {
      const t = ease(end, 0, 0.75)
      length = lerp(length, 4.65, t)
      elevation = lerp(elevation, input.pitch + 0.49, t)
      height = lerp(height, 0.3, t)
      angle += 0.6 * t
    }
    if (capture) {
      angle = heading + 0.48
      elevation = 0.48
      length = 11.15
      height = 2.03
      fov = 39
    }
    if (fov !== camera.fov) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    elevation = clamp(elevation, -0.48, 1.5)
    length *= clamp(1 / camera.aspect, 1, canopy > 0.1 ? 1.95 : 1.24)
    look.copy(fall.state.active ? fall.state.focus : root.position)
    camera.position
      .set(
        -Math.sin(angle) * Math.cos(elevation),
        Math.sin(elevation),
        Math.cos(angle) * Math.cos(elevation),
      )
      .multiplyScalar(length)
      .add(look)
    camera.position.y = Math.max(camera.position.y, floor(camera.position.x, camera.position.z) + 0.6)
    look.y += height
    camera.lookAt(look)
  }
  return { update, reset }
}
