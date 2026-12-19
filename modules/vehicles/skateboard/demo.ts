import * as T from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import { createInput } from '../../../packages/core/input'
import { disposeScene, fit } from '../../../apps/playground/art'
import { touch } from '../../../apps/playground/touch'
import type { Mount } from '../../../apps/playground/types'
import { createSkateboard } from './index'
import { park } from './demo/park'
import { createRider } from './demo/rider'

const mount: Mount = async ({ canvas, overlay, config, capture, frame }) => {
  await RAPIER.init()
  const world = new RAPIER.World({ x: 0, y: -14, z: 0 })
  const scene = new T.Scene()
  park(scene, world, capture)
  const board = createSkateboard(world, config.skateboard)
  const { state } = board
  const skater = createRider()
  scene.add(skater.root)
  const input = createInput(canvas)
  if (!capture) touch(overlay, input, config, { jump: 'Ollie', sprint: 'Tuck' })
  const camera = new T.PerspectiveCamera(49, 1, 0.045, 245)
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: capture })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const unobserve = fit(canvas, renderer, camera, capture)
  const lines = new T.LineSegments(
    new T.BufferGeometry(),
    new T.LineBasicMaterial({ color: '#84ff17', depthTest: false }),
  )
  lines.geometry.setAttribute('position', new T.BufferAttribute(world.debugRender().vertices, 3))
  lines.visible = false
  lines.renderOrder = 99
  scene.add(lines)

  const p = state.position
  const target = new T.Vector3(),
    offset = new T.Vector3()
  const ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 })
  let heading = 0
  function follow(dt: number) {
    const delta = state.heading - heading
    heading += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-dt * 7))
    const yaw = heading - input.yaw - 0.53 / (1 + state.speed * 0.39)
    const pitch = T.MathUtils.clamp(input.pitch, 0.035, 1.22)
    const distance = 3.96 + state.speed * 0.058
    target.set(p.x, p.y + 0.94, p.z)
    offset.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
    Object.assign(ray.origin, target)
    Object.assign(ray.dir, offset)
    const hit = world.castRay(ray, distance, true)
    camera.position
      .copy(target)
      .addScaledVector(offset, hit ? Math.max(0.5, hit.timeOfImpact - 0.18) : distance)
    camera.lookAt(target)
  }
  function reset() {
    board.reset()
    input.clear()
    input.yaw = heading = 0
    input.pitch = 0.26
  }

  if (capture) {
    // Reproduce the approach and pop at the lip from ordinary control inputs.
    for (let tick = 0; tick < 520 && state.airTime < 0.14; tick++) {
      board.advance(1 / 120, { push: 1, ollie: p.z < -6.1 && p.z > -8.36 })
    }
    camera.position.set(p.x - 2.41, p.y + 0.94, p.z - 1.38)
    camera.lookAt(p.x, p.y + 0.73, p.z - 0.13)
  }
  let raf = 0,
    last = performance.now()
  function render(now: number) {
    const dt = T.MathUtils.clamp((now - last) / 1000, 0, 0.1)
    last = now
    if (!capture) {
      const inputFrame = input.sample(dt)
      board.advance(dt, {
        push: -inputFrame.z,
        brake: inputFrame.z,
        steer: inputFrame.x,
        ollie: inputFrame.jump,
        tuck: inputFrame.sprint,
      })
      if (p.y < -4 || Math.abs(p.x) > 18 || Math.abs(p.z) > 24) reset()
      follow(dt)
    }
    skater.pose(state)
    renderer.render(scene, camera)
    frame()
    if (!capture) raf = requestAnimationFrame(render)
  }
  raf = requestAnimationFrame(render)
  return {
    configure(c) {
      board.configure(c.skateboard)
    },
    debug(show) {
      lines.visible = show
    },
    stats() {
      return {
        mode: !state.grounded ? 'air' : state.charge ? 'charge' : state.speed > 0.1 ? 'rolling' : 'idle',
        speed: +state.speed.toFixed(2),
        x: +p.x.toFixed(2),
        y: +p.y.toFixed(2),
        z: +p.z.toFixed(2),
        draws: renderer.info.render.calls,
      }
    },
    reset,
    dispose() {
      cancelAnimationFrame(raf)
      input.dispose()
      overlay.replaceChildren()
      unobserve()
      disposeScene(scene)
      renderer.dispose()
      board.dispose()
      world.free()
    },
  }
}
export default mount
