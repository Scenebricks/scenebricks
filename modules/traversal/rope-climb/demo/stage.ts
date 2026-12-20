import * as T from 'three'
import { createInput } from '../../../../packages/core/input'
import { disposeScene, fit } from '../../../../apps/playground/art'
import { touch } from '../../../../apps/playground/touch'
import type { Context, Demo } from '../../../../apps/playground/types'
import { createClimber } from './climber'
import { outpost } from './outpost'

type SceneTools = {
  scene: T.Scene
  camera: T.PerspectiveCamera
  actor: ReturnType<typeof createClimber>
  build: ReturnType<typeof outpost>
  pad: ReturnType<typeof createInput>
  mobile: MediaQueryList
  readout: (title: string, hint: string) => void
}

type Exercise = {
  reset(): void
  configure: Demo['configure']
  draw(dt: number): void
  debug?(show: boolean): void
  dispose?(): void
  step(seconds: number, input: ReturnType<SceneTools['pad']['sample']>): void
  run(tick: number): boolean
  stats: NonNullable<Demo['stats']>
}

export function stage(
  ctx: Context,
  labels: { jump: string; sprint: string; label: string; title: string },
  make: (tools: SceneTools) => Exercise,
): Demo {
  const { canvas, overlay, capture, frame, config } = ctx
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: capture })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(47, 1, 0.042, 255)
  const unfit = fit(canvas, renderer, camera, capture, 1.5)
  const mobile = matchMedia('(any-pointer: coarse)')
  const pad = createInput(canvas)
  pad.pitch = 0
  const unbind = capture ? undefined : touch(overlay, pad, config, labels)
  const panel = document.createElement('div')
  panel.style.cssText =
    'position:absolute;top:max(10px,env(safe-area-inset-top));left:50%;translate:-50% 0;padding:8px 13px;background:rgba(9,27,42,.91);border:1px solid #ffffff30;border-radius:12px;box-shadow:0 2px 8px #06203733;pointer-events:none;text-align:center;white-space:nowrap;user-select:none;-webkit-user-select:none;color:#90fce2;font:700 12px system-ui'
  const title = document.createElement('div'),
    hint = document.createElement('div')
  hint.style.cssText = 'margin-top:2px;color:#e1f1f6;font:550 11px system-ui'
  panel.append(title, hint)
  if (!capture) overlay.append(panel)
  function readout(label: string, help: string) {
    if (title.textContent !== label) title.textContent = label
    if (hint.textContent !== help) hint.textContent = help
  }
  const actor = createClimber(scene)
  const build = outpost(scene, capture)
  const course = make({ camera, scene, actor, build, pad, readout, mobile })
  build.bake()
  let replay: 'idle' | 'running' | 'done' = 'idle',
    tick = 0,
    remainder = 0,
    changed = true,
    lastMode = '',
    last = performance.now(),
    raf = 0
  function reset() {
    pad.clear()
    pad.yaw = pad.pitch = tick = remainder = 0
    course.reset()
    replay = 'idle'
    changed = true
  }
  function draw(now: number) {
    const dt = T.MathUtils.clamp((now - last) / 1000, 0, 0.1)
    last = now
    if (!capture) {
      const input = pad.sample(dt)
      if (input.jump || input.sprint || input.x || input.z) replay = 'idle'
      if (replay === 'running') {
        remainder += dt
        while (remainder + 1e-10 >= 1 / 120) {
          remainder -= 1 / 120
          if (!course.run(tick++)) {
            replay = 'done'
            break
          }
        }
      } else course.step(dt, input)
    }
    course.draw(dt)
    renderer.render(scene, camera)
    const mode = String(course.stats().mode) + replay
    frame(changed || mode !== lastMode)
    lastMode = mode
    changed = false
    if (!capture) raf = requestAnimationFrame(draw)
  }
  raf = requestAnimationFrame(draw)
  return {
    replayPreview: { label: labels.label, title: labels.title },
    replay() {
      reset()
      replay = 'running'
    },
    configure(c) {
      course.configure(c)
      changed = true
    },
    stats: () => ({ ...course.stats(), replay, draws: renderer.info.render.calls }),
    debug(visible) {
      actor.hints.visible = visible
      course.debug?.(visible)
      changed = true
    },
    reset,
    dispose() {
      cancelAnimationFrame(raf)
      unfit()
      unbind?.()
      pad.dispose()
      course.dispose?.()
      overlay.replaceChildren()
      disposeScene(scene)
      renderer.dispose()
    },
  }
}
