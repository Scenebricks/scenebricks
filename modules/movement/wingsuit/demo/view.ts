import * as T from 'three'
import type { createPilot } from '../../parachute/demo/pilot'
import type { createFall } from '../../parachute/demo/fall'
import type { Run } from './run'
import { siteHeight } from './sites'

const { smootherstep: ease, lerp, clamp } = T.MathUtils
const upright = Math.PI / 2

export function flightView(
  camera: T.PerspectiveCamera,
  pilot: ReturnType<typeof createPilot>,
  fall: ReturnType<typeof createFall>,
  run: Run,
  capture: boolean,
) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const target = new T.Vector3(),
    ray = new T.Vector3()
  const { root } = pilot
  const { result } = run
  let end = 0
  function reset() {
    end = 0
    fall.reset()
  }
  function update(
    elapsed: number,
    dt: number,
    input: { pitch: number; yaw: number },
    flightPitch: number,
  ) {
    const { position: p, heading, bank, speed, canopy, under, impactVelocity, dive } = run.current()
    const { phase, time, replay } = result
    const ready = phase === 'ready',
      crashed = phase === 'crash',
      landed = phase === 'landed'
    if (run.terminal()) end += dt
    const jump = ease(time, 0.67, 1.9)
    const spread = result.practice ? 1 : ease(time, 1.04, 2)
    const hang = under ? ease(run.chute.time, 0.04, 1.14) : 0
    const stand = under ? hang : 1 - jump
    const collapse = landed ? ease(end, 0.18, 1.36) : 0
    const crouch = landed
      ? Math.sin(Math.PI * clamp(end / 0.68, 0, 1))
      : run.onDeck()
        ? Math.sin(Math.PI * clamp(time / 0.3, 0, 1)) * 0.75
        : 0
    const stride = result.practice
      ? 0
      : Math.sin(4.5 * Math.PI * clamp((time - 0.14) / 0.78, 0, 1)) * (1 - ease(time, 0.92, 1.57))
    if (!fall.state.active) {
      pilot.pose(elapsed, bank, dive, speed, {
        spread,
        canopy: canopy * (1 - collapse),
        upright: stand,
        crouch,
        stride,
      })
      root.position.copy(p)
      if (run.onDeck() || landed) root.position.y += pilot.bootHeight - 1
      const pitch = result.practice ? -0.24 : flightPitch
      root.rotation.set(lerp(pitch, upright, stand), -heading, -bank * (1 - collapse), 'YXZ')
      if (crashed && run.options.ragdoll) fall.begin(impactVelocity)
    } else fall.advance(dt)

    const intro =
      capture || ready ? 1 : reduced.matches || replay !== 'running' ? 0 : 1 - ease(time, 1.28, 4.18)
    const narrow = clamp(1 / camera.aspect, 1, 1.58)
    const fov = capture ? 42 : ready ? 45 : 55 + (reduced.matches ? 0 : clamp((speed - 32) * 0.4, 0, 12))
    if (fov !== camera.fov) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    const zoom = landed ? ease(end, 0.48, 2.2) : 0
    const chute = under ? ease(run.chute.time, 0, 1.05) : 0
    let length = lerp(lerp(4.6, capture ? 2.73 : 3.65, intro), lerp(12.5, 4.6, zoom), chute)
    let angle =
      heading +
      input.yaw +
      (capture ? 2.82 : 2.58) * intro +
      chute * (0.32 + zoom * (reduced.matches ? 0 : 2.34))
    let elevation = capture ? 0.11 : input.pitch + lerp(-flightPitch * jump, -0.095, intro)
    let height = length * lerp(0.134, capture ? 0.012 : 0.045, intro)
    if (under) {
      elevation = lerp(
        input.pitch - (result.practice ? -0.24 : flightPitch),
        input.pitch + 0.3 + 0.16 * zoom,
        chute,
      )
      height = lerp(0.6, lerp(1.32, 0.06, zoom), chute)
    }
    if (crashed) {
      const blend = ease(end, 0, 0.78)
      length = lerp(length, 4.4, blend)
      angle += 0.69 * blend
      elevation = lerp(elevation, input.pitch + 0.42, blend)
      height = lerp(height, 0.24, blend)
    }
    length *= narrow
    elevation = clamp(elevation, -0.25, 1.45)
    target.copy(fall.state.active ? fall.state.focus : p)
    camera.position
      .set(
        -Math.sin(angle) * Math.cos(elevation),
        Math.sin(elevation),
        Math.cos(angle) * Math.cos(elevation),
      )
      .multiplyScalar(length)
      .add(target)
    const min = siteHeight(camera.position.x, camera.position.z) + 0.6
    if (camera.position.y < min) camera.position.y = Math.min(target.y + length, min)
    target.y += height
    camera.up.set(0, 1, 0)
    if (!reduced.matches && !crashed) {
      ray.copy(target).sub(camera.position).normalize()
      camera.up.applyAxisAngle(ray, 0.15 * bank * (1 - intro) * (1 - collapse))
    }
    camera.lookAt(target)
  }
  return { update, reset }
}
