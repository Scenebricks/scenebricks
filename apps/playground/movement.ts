import * as T from 'three'
import { createInput, createCamera, createCharacterView } from '../../packages/core'
import { createController } from '../../modules/movement/third-person'
import { createExtensions } from './extensions'
import { createCourseReplay } from './replay'
import { createWake } from './wake'
import { course, landscape } from './course'
import { disposeScene, fit } from './art'
import { createBody, type CharacterId } from './characters'
import type { Mount } from './types'

import { touch } from './touch'

export const mountMovement: Mount = async ({ canvas, overlay, config, capture, frame }) => {
  const query = new URLSearchParams(location.search)
  const id = query.get('module') ?? 'third-person'
  const level = course(id)
  const extensions = createExtensions()
  const actor = await createController(level, config['third-person'], extensions(config))
  const { state } = actor
  const courseReplay = id === 'playground' ? createCourseReplay(actor) : undefined
  const input = createInput(canvas)
  // Keep the central ring in sight on the take-off platform.
  const initialPitch = id === 'rope-swing' ? -0.062 : 0.26
  input.pitch = initialPitch
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: capture })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(57, 1, 0.06, 260)
  const follow = createCamera(camera, 4.1, 1.27)
  const resize = fit(canvas, renderer, camera, capture)
  const water = landscape(scene, level, id, capture)
  const wake = createWake(scene, -0.17)
  actor.animate(wake.step)
  let character: CharacterId = 'explorer'
  const view = createCharacterView(scene, createBody(character))
  view.update(state, 0)
  actor.animate(view.update)
  const debug = new T.LineSegments(
    new T.BufferGeometry(),
    new T.LineBasicMaterial({ color: '#88ff33', depthTest: false }),
  )
  debug.frustumCulled = false
  debug.renderOrder = 99
  debug.visible = false
  scene.add(debug)
  const rope = new T.Mesh(
    new T.CylinderGeometry(0.036, 0.036, 1, 8),
    new T.MeshBasicMaterial({ color: '#ff7d11' }),
  )
  scene.add(rope)
  const pulseMesh = new T.Mesh(
    new T.TorusGeometry(1, 0.026, 6, 48),
    new T.MeshBasicMaterial({ color: '#bcffff', transparent: true }),
  )
  pulseMesh.rotation.x = Math.PI / 2
  scene.add(pulseMesh)
  let pulse = -10
  actor.on((event) => {
    if (event.type === 'jump' || event.type === 'water-enter' || event.type === 'land') {
      pulse = state.time
      pulseMesh.position.copy(state.position).y =
        event.type === 'water-enter' ? -0.1 : state.position.y + 0.06
    }
    if (event.type === 'reset') {
      pulse = -10
      wake.reset()
      view.update(state, 0)
    }
  })
  const up = new T.Vector3(0, 1, 0)
  const hand = new T.Vector3(),
    ropeDirection = new T.Vector3()
  let unbindTouch = capture ? undefined : touch(overlay, input, config)
  const bindings = (settings: typeof config) => Object.keys(settings).sort().join(',')
  let enabled = bindings(config)
  let last = performance.now(),
    raf = 0
  function recenter() {
    input.clear()
    input.yaw = 0
    input.pitch = initialPitch
    follow.reset()
  }
  function reset() {
    actor.reset()
    recenter()
  }
  function render(now: number) {
    const dt = Math.max(0, Math.min(0.1, (now - last) / 1000))
    last = now
    if (!capture) {
      if (courseReplay) courseReplay.update(dt, input.sample(dt))
      else actor.advance(dt, input.sample(dt))
      if (state.position.y < -7) reset()
    }
    const { anchor } = state
    water(state.time)
    wake.draw(state.time)
    const elapsed = state.time - pulse
    pulseMesh.visible = elapsed < 0.46
    pulseMesh.scale.setScalar(0.3 + elapsed * 2.3)
    pulseMesh.material.opacity = 1 - elapsed / 0.46
    rope.visible = !!anchor
    if (anchor) {
      const start = view.attachment('grip', hand),
        dir = ropeDirection.copy(anchor).sub(start)
      rope.scale.y = dir.length()
      rope.position.copy(start).addScaledVector(dir, 0.5)
      rope.quaternion.setFromUnitVectors(up, dir.normalize())
    }
    if (debug.visible) {
      debug.geometry.dispose()
      debug.geometry = new T.BufferGeometry()
      debug.geometry.setAttribute('position', new T.BufferAttribute(actor.debug().vertices, 3))
    }
    if (!capture) follow.update(dt, state, input.yaw, input.pitch, level)
    renderer.render(scene, camera)
    frame()
    if (!capture) raf = requestAnimationFrame(render)
  }
  if (capture) {
    const hero = query.has('hero')
    if (hero) actor.reset({ x: 0, y: 3.22, z: -4.3 })
    const frames: Record<string, number> = {
      'wall-climb': 73,
      'rope-swing': 66,
      swimming: 59,
      'double-jump': 44,
    }
    for (let i = 0; i < (frames[id] ?? 26); i++)
      actor.advance(1 / 60, {
        z: -1,
        sprint: id === 'third-person',
        climb: id === 'wall-climb',
        grapple: id === 'rope-swing',
        jump: id === 'double-jump' && (i === 10 || i === 30),
      })
    const p = state.position
    camera.fov = hero ? 44 : 48
    camera.updateProjectionMatrix()
    const shots: Record<string, number[]> = {
      hero: [1.67, 1.46, 3.1, -0.42, 0.93, -0.34],
      'wall-climb': [-2.19, 1.64, 2.46, 0.28, 0.93, -0.16],
      'double-jump': [3.02, 0.42, 1.92, -0.26, 0.74, -0.35],
      'rope-swing': [-3.87, 0.18, 2.29, 0.21, 1.51, -0.48],
      swimming: [1.69, 2.14, -1.8, 0.02, 1.33, -0.19],
    }
    const [x, y, z, tx, ty, tz] = shots[hero ? 'hero' : id] ?? [-2, 1.39, 2.54, 0.32, 0.93, -0.34]
    camera.position.set(p.x + x, p.y + y, p.z + z)
    camera.lookAt(p.x + tx, p.y + ty, p.z + tz)
  }
  raf = requestAnimationFrame(render)
  return {
    character(id) {
      if ((id !== 'explorer' && id !== 'capsule') || id === character) return
      view.swap(createBody(id), state)
      character = id
    },
    configure(c) {
      courseReplay?.stop()
      actor.configure(c['third-person'])
      actor.use(extensions(c))
      // Retain held inputs when only the tuning changes.
      const next = bindings(c)
      if (!capture && enabled !== next) {
        enabled = next
        input.clear()
        unbindTouch?.()
        unbindTouch = touch(overlay, input, c)
      }
    },
    replay: courseReplay
      ? () => {
          recenter()
          courseReplay.start()
        }
      : undefined,
    debug(show) {
      debug.visible = show
    },
    stats() {
      const p = state.position
      return {
        ...courseReplay?.stats(),
        character,
        mode: state.mode,
        x: +p.x.toFixed(2),
        y: +p.y.toFixed(2),
        z: +p.z.toFixed(2),
        speed: +Math.hypot(state.velocity.x, state.velocity.z).toFixed(1),
        draws: renderer.info.render.calls,
      }
    },
    reset,
    dispose() {
      cancelAnimationFrame(raf)
      resize()
      input.dispose()
      actor.dispose()
      view.dispose()
      overlay.replaceChildren()
      disposeScene(scene)
      renderer.dispose()
    },
  }
}
