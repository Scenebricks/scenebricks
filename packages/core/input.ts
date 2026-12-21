import { clamp, type Input } from './runtime'
import { bindHold } from './touch'

const bindings = {
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  forward: ['KeyW', 'ArrowUp'],
  back: ['KeyS', 'ArrowDown'],
  jump: ['Space'],
  flip: [] as string[],
  spinLeft: [] as string[],
  spinRight: [] as string[],
  grind: [] as string[],
  exitRail: [] as string[],
  sprint: ['ShiftLeft', 'ShiftRight'],
  walk: ['AltLeft', 'AltRight'],
  climb: ['KeyE'],
  grapple: ['KeyQ'],
  reelIn: ['KeyR'],
  reelOut: ['KeyF'],
  dive: ['KeyC'],
}
export type Action = keyof typeof bindings
type Mapping = Partial<Record<Action, readonly string[]>>

/**
 * Sample once per frame. Use bindButton and bindStick for on-screen controls.
 * Opt into grind for two-axis trick selection, exitRail for a separate
 * release button and flip for one aerial press per tap. For example,
 * { flip: ['KeyF'] } reserves F and the west face button for skating.
 * Opt into spinLeft and spinRight to give those actions the corresponding
 * gamepad shoulders. Use [] for an action without a keyboard shortcut.
 */
export function createInput(element: HTMLElement, mapping: Mapping = {}) {
  const keys = { ...bindings, ...mapping }
  const rails = mapping.grind !== undefined
  const exitRail = mapping.exitRail !== undefined
  const flips = mapping.flip !== undefined
  const spinLeft = mapping.spinLeft !== undefined
  const spinRight = mapping.spinRight !== undefined
  if (spinLeft || spinRight) {
    const spinKeys = new Set([...keys.spinLeft, ...keys.spinRight])
    if (!mapping.walk) keys.walk = keys.walk.filter((code) => !spinKeys.has(code))
    if (!mapping.grapple) keys.grapple = keys.grapple.filter((code) => !spinKeys.has(code))
  }
  if (flips && !mapping.reelOut) keys.reelOut = keys.reelOut.filter((code) => !keys.flip.includes(code))
  const actions = Object.keys(keys) as Action[]
  const bound = new Set(Object.values(keys).flat())
  const down = new Set<string>()
  const virtual = new Set<Action>()
  const targets = new Set<ReturnType<typeof bindHold>>()
  function own(binding: ReturnType<typeof bindHold>) {
    targets.add(binding)
    return () => {
      if (targets.delete(binding)) binding.dispose()
    }
  }
  let touchX = 0,
    touchZ = 0,
    jumpPulse = false,
    divePulse = false,
    exitPulse = false
  // A quick chord can be released before the next sample. Keep its direction
  // separate from the live steering axis used to balance after contact.
  let grindPulse: ReturnType<typeof trickAxes> | undefined
  let flipPulse: ReturnType<typeof trickAxes> | undefined
  let padFlipHeld = false
  let spinPulse = 0,
    padLeftHeld = false,
    padRightHeld = false
  let padAllowed = true
  let pointer: number | undefined
  let px = 0,
    py = 0
  const listeners = new AbortController()
  const options = { signal: listeners.signal }
  const oldTouchAction = element.style.touchAction
  element.style.touchAction = 'none'

  function clear() {
    for (const target of targets) target.clear()
    down.clear()
    virtual.clear()
    pointer = undefined
    jumpPulse = divePulse = exitPulse = false
    spinPulse = 0
    flipPulse = grindPulse = undefined
    touchX = touchZ = 0
  }
  function held(action: Action) {
    return virtual.has(action) || keys[action].some((k) => down.has(k))
  }
  function direction(positive: Action, negative: Action) {
    return Number(held(positive)) - Number(held(negative))
  }
  function horizontal() {
    return touchX + direction('right', 'left')
  }
  function vertical() {
    return touchZ + direction('back', 'forward')
  }
  function arrow(action: Action) {
    return Number(keys[action].some((code) => code.startsWith('Arrow') && down.has(code)))
  }
  function trickAxes() {
    // Use the arrow cluster as a separate trick selector while pushing on W.
    // A direction on the D-pad takes the same precedence over the left stick.
    const x = arrow('right') - arrow('left')
    const z = arrow('back') - arrow('forward')
    return x || z ? { x, z, arrows: true } : { x: horizontal(), z: vertical(), arrows: false }
  }
  function pressed(action: Action) {
    if (action === 'jump') jumpPulse = true
    // An explicitly mapped deployment key can be tapped between two frames.
    if (action === 'dive' && mapping.dive !== undefined) divePulse = true
    if (exitRail && action === 'exitRail') exitPulse = true
    if (flips && action === 'flip') flipPulse = trickAxes()
    if (spinLeft && action === 'spinLeft') spinPulse--
    if (spinRight && action === 'spinRight') spinPulse++
    if (
      rails &&
      (action === 'grind' || (held('grind') && ['forward', 'back', 'left', 'right'].includes(action)))
    )
      grindPulse = trickAxes()
  }
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.metaKey || e.ctrlKey || !bound.has(e.code)) return
      if (
        e.target instanceof HTMLElement &&
        (e.target.isContentEditable || e.target.closest('input,textarea,select,button,a'))
      )
        return
      e.preventDefault()
      if (down.has(e.code)) return
      down.add(e.code)
      if (!e.repeat) {
        for (const action of actions) if (keys[action].includes(e.code)) pressed(action)
      }
    },
    options,
  )
  window.addEventListener(
    'keyup',
    (e) => {
      down.delete(e.code)
    },
    options,
  )
  window.addEventListener('blur', clear, options)
  element.addEventListener(
    'pointerdown',
    (e) => {
      if (pointer !== undefined || e.button !== 0) return
      element.focus({ preventScroll: true })
      element.setPointerCapture(e.pointerId)
      pointer = e.pointerId
      px = e.clientX
      py = e.clientY
    },
    options,
  )
  element.addEventListener(
    'pointermove',
    (e) => {
      if (pointer !== e.pointerId) return
      look((px - e.clientX) * 0.005, (e.clientY - py) * 0.005)
      px = e.clientX
      py = e.clientY
    },
    options,
  )
  element.addEventListener(
    'lostpointercapture',
    (e) => {
      if (e.pointerId === pointer) pointer = undefined
    },
    options,
  )
  function look(dx: number, dy: number) {
    controls.yaw += dx
    controls.pitch = clamp(controls.pitch + dy, -0.45, 1.3)
  }
  const controls = {
    yaw: 0,
    pitch: 0.26,
    /** True while a pointer owns the camera, including when held still. */
    get looking() {
      return pointer !== undefined
    },
    clear,
    /** Bind a dedicated hold button. Call the returned function before replacing it. */
    bindButton(target: HTMLElement, action: Action) {
      return own(
        bindHold(
          target,
          () => controls.press(action, true),
          () => controls.press(action, false),
        ),
      )
    },
    /** Movement is normalized to the base size. Paint the thumb from the same axes. */
    bindStick(target: HTMLElement, paint?: (x: number, z: number) => void) {
      function set(x: number, z: number) {
        controls.move(x, z)
        paint?.(x, z)
      }
      function drag(e: PointerEvent) {
        const rect = target.getBoundingClientRect()
        const x = e.clientX - rect.left - rect.width / 2
        const z = e.clientY - rect.top - rect.height / 2
        const distance = Math.hypot(x, z)
        const radius = Math.min(rect.width, rect.height) / 3
        if (!radius || distance <= radius * 0.1) return set(0, 0)
        const scale = Math.min(1, (distance / radius - 0.1) / 0.9) / distance
        set(x * scale, z * scale)
      }
      return own(bindHold(target, drag, () => set(0, 0), drag))
    },
    press(action: Action, active: boolean) {
      if (active === virtual.has(action)) return
      if (active) {
        virtual.add(action)
        pressed(action)
      } else virtual.delete(action)
    },
    move(x: number, z: number) {
      touchX = x
      touchZ = z
      if (rails && held('grind') && (x || z)) grindPulse = trickAxes()
    },
    sample(dt = 1 / 60): Input {
      let pad: Gamepad | null | undefined
      if (padAllowed) {
        try {
          pad = navigator.getGamepads?.()?.find((g) => g?.mapping === 'standard')
        } catch {
          padAllowed = false
        } // Restricted contexts may disable this API.
      }
      const axis = (i: number) => {
        const x = pad?.axes[i] ?? 0
        return Math.abs(x) < 0.16 ? 0 : x
      }
      const button = (i: number) => !!pad?.buttons[i]?.pressed
      const dpadX = rails || flips ? Number(button(15)) - Number(button(14)) : 0
      const dpadZ = rails || flips ? Number(button(13)) - Number(button(12)) : 0
      const padX = dpadX || axis(0)
      const padZ = dpadZ || axis(1)
      function trickDirection(intent = trickAxes()) {
        if (dpadX || dpadZ) return { x: dpadX, z: dpadZ }
        return {
          x: clamp(intent.x + (intent.arrows ? 0 : padX), -1, 1),
          z: clamp(intent.z + (intent.arrows ? 0 : padZ), -1, 1),
        }
      }
      look(-axis(2) * dt * 2.8, axis(3) * dt * 2.8)
      const jump = jumpPulse || held('jump') || button(0)
      jumpPulse = false
      const input: Input = {
        x: clamp(horizontal() + padX, -1, 1),
        z: clamp(vertical() + padZ, -1, 1),
        yaw: controls.yaw,
        jump,
        sprint: held('sprint') || button(10),
        walk: held('walk') || (!spinLeft && button(4)),
        climb: held('climb') || (!flips && button(2)),
        grapple: held('grapple') || (!spinRight && button(5)),
        reel: clamp(direction('reelIn', 'reelOut') + Number(button(7)) - Number(button(6)), -1, 1),
        dive: divePulse || held('dive') || button(1),
      }
      if (spinLeft || spinRight) {
        const left = spinLeft && button(4)
        const right = spinRight && button(5)
        if (left && !padLeftHeld) spinPulse--
        if (right && !padRightHeld) spinPulse++
        padLeftHeld = left
        padRightHeld = right
        // Capture both halves of a quick double tap, even on a slow frame.
        if (spinPulse < 0) input.spin = spinPulse < -1 ? -2 : -1
        if (spinPulse > 0) input.spin = spinPulse > 1 ? 2 : 1
        spinPulse = 0
      }
      if (flips) {
        const padFlip = button(2)
        input.flip = flipPulse !== undefined || (padFlip && !padFlipHeld)
        if (input.flip) {
          const { x } = trickDirection(flipPulse)
          input.flipX = x <= -0.4 ? -1 : x >= 0.4 ? 1 : 0
        }
        flipPulse = undefined
        padFlipHeld = padFlip
      }
      if (rails) {
        input.grind = grindPulse !== undefined || held('grind') || button(3)
        if (input.grind) {
          const { x, z } = trickDirection(grindPulse)
          input.grindX = x
          input.grindZ = z
        }
        grindPulse = undefined
      }
      if (exitRail) {
        input.exitRail = exitPulse || held('exitRail') || button(1)
        exitPulse = false
      }
      divePulse = false
      return input
    },
    dispose() {
      listeners.abort()
      clear()
      for (const target of targets) target.dispose()
      targets.clear()
      element.style.touchAction = oldTouchAction
    },
  }
  return controls
}
