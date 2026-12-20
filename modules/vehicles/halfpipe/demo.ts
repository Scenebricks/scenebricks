import RAPIER from '@dimforge/rapier3d-compat'
import * as T from 'three'
import { createInput } from '../../../packages/core/input'
import type { Mount } from '../../../apps/playground/types'
import { disposeScene, fit } from '../../../apps/playground/art'
import { touch } from '../../../apps/playground/touch'
import { createSkateboard, flipFor } from '../skateboard'
import { createRider } from '../skateboard/rider'
import { skateBindings, skateTouch } from '../skateboard/controls'
import { trickLabel, trickStats } from '../skateboard/demo/tricks'
import { headland } from '../skateboard/demo/headland'
import { createHalfpipe } from './index'
import { createPipeMesh } from './mesh'
import { followPipe } from './camera'

const mount: Mount = async ({ canvas, overlay, capture, frame, config }) => {
  await RAPIER.init()
  const world = new RAPIER.World({ x: 0, y: -14, z: 0 })
  world.createCollider(RAPIER.ColliderDesc.cuboid(18, 0.5, 24).setTranslation(0, -0.5, 0))
  // Block entry through the back and side of a wall from the street.
  for (const side of [-1, 1])
    world.createCollider(RAPIER.ColliderDesc.cuboid(11, 2.8, 3.75).setTranslation(0, 2.8, side * 10.75))
  world.step()
  const scene = new T.Scene()
  const animate = headland(scene, capture)
  const camera = new T.PerspectiveCamera(48, 1, 0.04, 245)
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: capture })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const unobserve = fit(canvas, renderer, camera, capture, 2)
  const board = createSkateboard(world, config.skateboard)
  const b = board.state
  const rider = createRider('stylized')
  const pipe = createHalfpipe(board, {}, config.halfpipe)
  const { state } = pipe
  const mesh = createPipeMesh(pipe.profile)
  const up = new T.ArrowHelper(new T.Vector3(0, 1, 0), new T.Vector3(), 2, 0x8affbf)
  const speed = new T.ArrowHelper(new T.Vector3(0, 0, -1), new T.Vector3(), 2, 0xffbb17)
  const direction = new T.Vector3()
  up.visible = speed.visible = false
  scene.add(mesh, rider.root, up, speed)
  const input = createInput(canvas, skateBindings)
  const coarse = matchMedia('(any-pointer: coarse)')
  const panel = document.createElement('div')
  const start = document.createElement('button')
  const reading = document.createElement('span')
  const cue = document.createElement('span')
  if (!capture) {
    touch(overlay, input, config, { ...skateTouch, jump: 'Boost' })
    panel.style.cssText =
      'position:absolute;top:max(12px,env(safe-area-inset-top));left:50%;translate:-50% 0;display:flex;align-items:center;gap:10px;padding:7px 10px;border:1px solid #fff3;border-radius:12px;background:#091928e8;color:#f6ffff;font:650 clamp(11px,2vw,13px)/1.4 system-ui;font-variant-numeric:tabular-nums;white-space:nowrap;user-select:none;-webkit-user-select:none;pointer-events:none'
    start.type = 'button'
    start.style.cssText =
      'pointer-events:auto;padding:0 13px;min-height:44px;border-radius:8px;border:0;color:#082c30;background:#80f3d6;font:700 13px system-ui'
    start.textContent = 'Ride halfpipe'
    start.onclick = () => begin(false)
    const text = document.createElement('div')
    cue.style.cssText = 'display:block;color:#8affde'
    text.append(reading, cue)
    panel.append(start, text)
    overlay.append(panel)
  }
  let replay: 'idle' | 'running' | 'done' = 'idle'
  let idle = true,
    changed = true,
    elapsed = 0,
    sinceLand = Infinity,
    raf = 0,
    intro = 1
  const centre = new T.Vector3()
  let previous = performance.now()
  function reset() {
    input.clear()
    input.yaw = 0
    input.pitch = 0.26
    pipe.reset(0)
    replay = 'idle'
    elapsed = 0
    intro = 1
    sinceLand = Infinity
    idle = changed = true
  }
  function begin(automatic: boolean) {
    // A second thumb can start the run before the next animation frame.
    // Consume pending actions before reset clears the input buffers.
    const pending = automatic ? undefined : input.sample(0)
    if (pending?.spin) board.spin.tap(pending.spin)
    const spin = b.spin.queued,
      flip = pending?.flip ? flipFor(pending.flipX) : b.air.queued,
      boost = state.boost || !!pending?.jump
    reset()
    pipe.reset()
    idle = false
    if (automatic) {
      replay = 'running'
      pipe.advance(0, { spin: 360, flip: 'Kickflip', ollie: true })
    } else {
      pipe.advance(0, { spin, flip: flip ?? undefined, ollie: boost })
    }
    if (!capture) canvas.focus({ preventScroll: true })
  }
  function advance(dt: number) {
    const sample = input.sample(dt)
    if (sample.x || sample.z || sample.flip || sample.jump || sample.sprint || sample.spin)
      replay = 'idle'
    if (sample.z || (sample.x && !sample.flip)) idle = false
    if (sample.spin) board.spin.tap(sample.spin)
    const controls = {
      push: replay === 'running' ? 1 : -sample.z,
      brake: sample.z,
      steer: sample.x,
      tuck: sample.sprint,
      ollie: sample.jump,
      flip: sample.flip ? flipFor(sample.flipX) : undefined,
    }
    const previous = state.landings
    if (state.phase === 'exit') {
      board.advance(dt, controls)
      if (!pipe.enter() && (Math.abs(b.position.x) > 17.7 || Math.abs(b.position.z) > 23.5)) reset()
    } else pipe.advance(dt, controls)
    sinceLand += dt
    if (state.landings !== previous) {
      sinceLand = 0
      if (replay === 'running') {
        if (state.landings === 1) pipe.advance(0, { spin: -180, flip: 'Heelflip' })
        else replay = 'done'
      }
    }
    if (replay === 'running' && elapsed > 16) replay = 'done'
  }
  function display() {
    const next = trickLabel(b, 'queued'),
      active = trickLabel(b, 'active')
    const last = sinceLand < 1 && trickLabel(b, 'landed')
    const outside = state.phase === 'exit'
    start.hidden = !idle && !outside
    const help = coarse.matches ? 'Stick ↑ to pump' : 'Hold W to pump'
    const trick = next || (coarse.matches ? 'Flip · ↶ ↷ spin' : 'F flip · Z / X spin')
    const hint =
      idle || outside
        ? help
        : b.speed.toFixed(1) +
          ' m/s · ' +
          (state.phase === 'air'
            ? '+' + state.height.toFixed(1) + ' m'
            : 'Best ' + state.bestAir.toFixed(1) + ' m')
    const message = outside
      ? 'Street'
      : active || (last ? '✓ ' + last : (state.boost ? 'Boost · ' : '') + trick)
    if (reading.textContent !== hint) reading.textContent = hint
    if (cue.textContent !== message) cue.textContent = message
  }
  function render(now: number) {
    const dt = T.MathUtils.clamp((now - previous) / 1000, 0, 0.1)
    previous = now
    const phase = state.phase,
      status = replay,
      wall = state.wall,
      boost = state.boost
    const flip = b.air.queued ?? b.air.active,
      spin = b.spin.queued ?? b.spin.active
    if (!capture) {
      advance(dt)
      elapsed += dt
      display()
      followPipe(camera, pipe, input)
      if (!idle || input.yaw || input.pitch !== 0.26) intro = Math.max(0, intro - dt / 0.66)
      if (intro) {
        // Let the open end frame both transitions before the first push.
        const t = T.MathUtils.smoothstep(intro, 0, 1)
        camera.position.lerp(centre.set(-14, 5.9, 0), t)
        camera.lookAt(
          centre.set(
            b.position.x,
            b.position.y + 0.8 + 0.92 * t,
            b.position.z + b.velocity.z * 0.056 * (1 - t),
          ),
        )
      }
    }
    rider.pose(b)
    animate(elapsed)
    if (up.visible) {
      up.position.copy(b.position)
      up.setDirection(b.normal)
      speed.position.copy(b.position)
      speed.setDirection(direction.copy(b.velocity).normalize())
      speed.setLength(Math.max(0.01, b.speed * 0.22))
    }
    renderer.render(scene, camera)
    frame(
      changed ||
        phase !== state.phase ||
        status !== replay ||
        wall !== state.wall ||
        boost !== state.boost ||
        flip !== (b.air.queued ?? b.air.active) ||
        spin !== (b.spin.queued ?? b.spin.active),
    )
    changed = false
    if (!capture) raf = requestAnimationFrame(render)
  }
  reset()
  if (capture) {
    // Advance real controls through the first pop. Frame the rider with the
    // lip and the second wall behind the silhouette.
    begin(true)
    board.spin.select(-360)
    for (let i = 0; i < 360 && b.airTime < 0.89; i++) pipe.advance(1 / 120, { push: 1 })
    const p = b.position
    camera.position.set(p.x + 2.9, p.y + 1.5, p.z - 2.1)
    camera.lookAt(p.x, p.y + 0.72, p.z + 0.18)
  }
  raf = requestAnimationFrame(render)
  return {
    replayPreview: {
      label: 'Play line',
      title: 'Pump into a 360° Kickflip and a 180° Heelflip on the other wall.',
    },
    replay() {
      begin(true)
    },
    reset,
    configure(c) {
      pipe.configure(c.halfpipe)
      if (c.skateboard) board.configure(c.skateboard)
      if (c['air-spin']) board.spin.configure(c['air-spin'])
      changed = true
    },
    debug(show) {
      up.visible = speed.visible = show
      changed = true
    },
    stats() {
      return {
        mode: idle ? 'idle' : state.phase,
        replay,
        ...state,
        ...trickStats(b),
        speed: +b.speed.toFixed(2),
        x: +b.position.x.toFixed(2),
        y: +b.position.y.toFixed(2),
        z: +b.position.z.toFixed(2),
        grounded: b.grounded,
        draws: renderer.info.render.calls,
      }
    },
    dispose() {
      cancelAnimationFrame(raf)
      input.dispose()
      overlay.replaceChildren()
      unobserve()
      pipe.dispose()
      rider.dispose()
      board.dispose()
      disposeScene(scene)
      renderer.dispose()
      world.free()
    },
  }
}
export default mount
