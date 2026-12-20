import * as T from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import { createInput } from '../../../packages/core/input'
import { disposeScene, fit } from '../../../apps/playground/art'
import { touch } from '../../../apps/playground/touch'
import type { Mount } from '../../../apps/playground/types'
import { createSkatePark, type Line } from '../../environment/skate-park'
import { parkReplay } from '../../environment/skate-park/demo/lines'
import { parkMenu } from '../../environment/skate-park/demo/menu'
import { promenade } from '../../environment/skate-park/demo/promenade'
import { followPipe } from '../halfpipe/camera'
import { flipFor } from '../skateboard'
import { railBindings, skateTouch } from '../skateboard/controls'
import { trickStats } from '../skateboard/demo/tricks'
import { railSparks } from './demo/track'
import { grindCamera } from './demo/camera'
import { grindHud } from './demo/hud'
const mount: Mount = async ({ canvas, overlay, config, capture, frame }) => {
  await RAPIER.init()
  const world = new RAPIER.World({ x: 0, y: -14, z: 0 })
  const scene = new T.Scene()
  const isPark = !!config['skate-park']
  const animate = promenade(scene, capture)
  const sparks = railSparks(scene)
  const park = createSkatePark(world, config['skate-park'], {
    skateboard: config.skateboard,
    spin: config['air-spin'],
    fall: config['active-ragdoll'],
    grind: config['rail-grind'],
  })
  const { pipe, pack } = park
  park.reset(isPark ? 'Twin curves' : 'Pier')
  const { board, rider, fall, grind, state } = pack
  scene.add(park.root)
  const replay = parkReplay(park)
  const p = board.state.position
  const camera = new T.PerspectiveCamera(capture ? 41 : 48, 1, 0.045, 245)
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: capture })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const unobserve = fit(canvas, renderer, camera, capture, 2)
  const input = createInput(canvas, railBindings)
  const untouch = !capture
    ? touch(overlay, input, config, {
        ...skateTouch,
        grind: 'Grind',
        exitRail: 'Exit',
      })
    : undefined
  let transfer: -1 | 1 | undefined
  const hud = capture
    ? undefined
    : grindHud(
        overlay,
        (approach, choice, flip) => {
          // Preserve a trick tapped in the same frame as the practice button.
          const pending = input.sample(0)
          if (pending.spin) board.spin.tap(pending.spin)
          const opening = flip ?? (pending.flip ? flipFor(pending.flipX) : board.state.air.queued)
          const turn = board.state.spin.queued
          recenter()
          canvas.focus({ preventScroll: true })
          replay.start(approach, choice)
          if (opening) board.air.select(opening)
          if (turn) board.spin.select(turn)
        },
        park,
        (side) => {
          replay.stop()
          transfer = side
          canvas.focus({ preventScroll: true })
        },
      )
  const menu = capture ? undefined : parkMenu(overlay, selectLine)
  const view = grindCamera(camera, world, input, board.state, state, fall.state)
  let skeleton: T.SkeletonHelper | undefined
  let changed = true,
    elapsed = 0,
    raf = 0,
    last = performance.now()
  function recenter() {
    input.clear()
    transfer = undefined
    view.reset()
    elapsed = 0
    changed = true
  }
  function selectLine(line: Line) {
    recenter()
    replay.stop()
    park.reset(line)
    canvas.focus({ preventScroll: true })
  }
  function reset() {
    menu?.close()
    selectLine(park.line)
  }
  function advance(dt: number) {
    if (menu?.open) return
    const {
      x,
      z,
      jump,
      sprint,
      grind: select,
      grindX,
      grindZ,
      exitRail,
      flip,
      flipX,
      spin,
    } = input.sample(dt)
    if (
      (!replay.practicing && (x || z || jump || sprint || select || exitRail || flip || spin)) ||
      ((park.line === 'Big air' || park.line === 'Bowl') &&
        ((x && !flip) || z || jump || sprint || select || exitRail))
    )
      replay.stop()
    if (spin && state.phase !== 'bail') board.spin.tap(spin)
    if (replay.status === 'running') {
      if (flip) board.air.select(flipFor(flipX))
      replay.advance(dt, select ? { x: grindX ?? x, z: grindZ ?? z } : undefined)
    } else
      park.advance(dt, {
        push: -z,
        brake: z,
        steer: x,
        tuck: sprint,
        ollie: jump,
        grind: select,
        grindX,
        grindZ,
        exitRail,
        transfer,
        flip: flip ? flipFor(flipX) : undefined,
      })
    transfer = undefined
  }
  function render(now: number) {
    const dt = T.MathUtils.clamp((now - last) / 1000, 0, 0.1)
    last = now
    const phase = state.phase,
      support = pipe.state.phase,
      fallPhase = fall.state.phase,
      preview = replay.status,
      target = state.targetRailId,
      armed = state.armed,
      queued = state.queued,
      aerial = board.state.air.active,
      nextFlip = board.state.air.queued,
      turning = board.state.spin.active,
      nextSpin = board.state.spin.queued,
      ready = state.hopReady
    if (!capture) advance(dt)
    elapsed += dt
    animate(capture ? 0 : elapsed, p)
    if (capture && isPark) {
      camera.position.set(p.x - 5.4, p.y + 3.5, p.z + 4.6)
      camera.lookAt(p.x + 0.3, p.y + 0.71, p.z - 0.7)
    } else if (pipe.state.phase !== 'exit')
      followPipe(camera, pipe, { yaw: input.yaw, pitch: input.pitch + 0.27 })
    else
      view.follow(
        dt,
        park.line === 'Pier' && replay.status !== 'idle' ? replay.time : undefined,
        capture,
      )
    sparks(dt, state, board.state)
    hud?.(state, board.state, replay.status === 'running', dt, replay.practicing)
    menu?.update(park.line, state.phase === 'grind')
    renderer.render(scene, camera)
    frame(
      changed ||
        support !== pipe.state.phase ||
        phase !== state.phase ||
        fallPhase !== fall.state.phase ||
        preview !== replay.status ||
        target !== state.targetRailId ||
        armed !== state.armed ||
        queued !== state.queued ||
        aerial !== board.state.air.active ||
        nextFlip !== board.state.air.queued ||
        turning !== board.state.spin.active ||
        nextSpin !== board.state.spin.queued ||
        ready !== state.hopReady,
    )
    changed = false
    if (!capture) raf = requestAnimationFrame(render)
  }
  recenter()
  if (capture) replay.thumbnail()
  raf = requestAnimationFrame(render)
  return {
    reset,
    replayPreview: {
      label: isPark ? 'Play line' : 'Play grind',
      title: 'Preview the selected line. Steer or jump to take over.',
    },
    replay() {
      menu?.close()
      recenter()
      const opening = board.state.air.queued
      const turn = board.state.spin.queued
      replay.start()
      if (opening) board.air.select(opening)
      if (turn) board.spin.select(turn)
    },
    configure(c) {
      board.configure(c.skateboard)
      if (c['air-spin']) board.spin.configure(c['air-spin'])
      fall.configure(c['active-ragdoll'])
      grind.configure(c['rail-grind'])
      if (c['skate-park']) park.configure(c['skate-park'])
      changed = true
    },
    debug(visible) {
      if (visible && !skeleton) {
        skeleton = new T.SkeletonHelper(rider.root)
        skeleton.setColors(new T.Color('#50ffda'), new T.Color('#fff98c'))
        skeleton.frustumCulled = false
        skeleton.renderOrder = 99
        scene.add(skeleton)
      }
      if (skeleton) skeleton.visible = visible
      changed = true
    },
    stats() {
      return {
        line: park.line,
        mode: pipe.state.phase === 'exit' ? state.phase : 'halfpipe',
        pipe: pipe.state.phase,
        launches: pipe.state.launches,
        landings: pipe.state.landings,
        aboveLip: +pipe.state.height.toFixed(2),
        transfers: state.transfers,
        leftRailId: state.leftRailId,
        rightRailId: state.rightRailId,
        phase: state.phase,
        replay: replay.status,
        railId: state.railId,
        targetRailId: state.targetRailId,
        trick: state.trick,
        noseSide: state.noseSide,
        autoCatch: state.autoCatch,
        armed: state.armed,
        queued: state.queued?.trick ?? null,
        ...trickStats(board.state),
        combo: state.combo,
        comboDistance: +state.comboDistance.toFixed(2),
        grounded: board.state.grounded,
        difficulty: state.difficulty,
        hopReady: state.hopReady,
        distance: +state.distance.toFixed(2),
        balance: state.difficulty === 'Ridiculous' ? null : +state.balance.toFixed(3),
        exit: state.exit,
        speed: +board.state.speed.toFixed(2),
        cameraHeading: +view.heading.toFixed(3),
        fallPhase: fall.state.phase,
        bodyCount: fall.state.bodyCount,
        colliders: world.colliders.len(),
        x: +p.x.toFixed(2),
        y: +p.y.toFixed(3),
        z: +p.z.toFixed(2),
        draws: renderer.info.render.calls,
      }
    },
    dispose() {
      cancelAnimationFrame(raf)
      untouch?.()
      input.dispose()
      overlay.replaceChildren()
      unobserve()
      park.dispose()
      disposeScene(scene)
      renderer.dispose()
      world.free()
    },
  }
}
export default mount
