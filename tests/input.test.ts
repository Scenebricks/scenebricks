import { afterEach, expect, test, vi } from 'vitest'
import { createInput } from '../packages/core/input'

// EventTarget exercises registration, cancellation and disposal without a DOM emulator.
function setup(getGamepads = () => [] as unknown[], mapping: Parameters<typeof createInput>[1] = {}) {
  const page = new EventTarget()
  const canvas = Object.assign(new EventTarget(), {
    style: { touchAction: 'auto' },
    focus: vi.fn(),
    setPointerCapture: vi.fn(),
  })
  vi.stubGlobal('window', page)
  vi.stubGlobal('HTMLElement', class {})
  vi.stubGlobal('navigator', { getGamepads })
  const controls = createInput(canvas as unknown as HTMLElement, { forward: ['KeyI'], ...mapping })
  return {
    controls,
    canvas,
    key(type: string, code: string) {
      const event = new Event(type, { cancelable: true })
      page.dispatchEvent(Object.assign(event, { code }))
      return event.defaultPrevented
    },
    pointer(type: string, pointerId: number, clientX: number, clientY: number) {
      canvas.dispatchEvent(Object.assign(new Event(type), { pointerId, clientX, clientY, button: 0 }))
    },
    blur() {
      page.dispatchEvent(new Event('blur'))
    },
  }
}
afterEach(() => vi.unstubAllGlobals())

function touchTarget() {
  const css = new Map([['user-select', 'text']])
  const target = Object.assign(new EventTarget(), {
    style: {
      getPropertyValue: (key: string) => css.get(key) ?? '',
      getPropertyPriority: () => '',
      setProperty: (key: string, value: string) => css.set(key, value),
    },
    setPointerCapture: vi.fn(),
    hasPointerCapture: () => true,
    releasePointerCapture: vi.fn(),
    setAttribute: vi.fn(),
    removeAttribute: vi.fn(),
    getBoundingClientRect: () => ({ left: 0, top: 0, height: 120, width: 120 }),
  })
  const send = (type: string, pointerId = 1, clientX = 60, clientY = 60) =>
    target.dispatchEvent(
      Object.assign(new Event(type, { cancelable: true }), { pointerId, button: 0, clientX, clientY }),
    )
  return { target, element: target as unknown as HTMLElement, css, send }
}

test('a mobile hold belongs to one pointer and leaves the host element reusable', () => {
  const { controls, blur } = setup()
  const { target, element, css, send } = touchTarget()
  const unbind = controls.bindButton(element, 'grapple')
  for (const key of ['-webkit-touch-callout', '-webkit-user-select', 'user-select', 'touch-action'])
    expect(css.get(key)).toBe('none')
  expect(send('selectstart')).toBe(false)
  send('pointerdown')
  send('pointerdown', 2)
  send('pointerup', 2)
  expect(controls.sample().grapple).toBe(true)
  send('lostpointercapture')
  expect(controls.sample().grapple).toBe(false)
  send('pointerdown', 3)
  blur()
  expect(controls.sample().grapple).toBe(false)
  send('pointerdown', 4)
  expect(controls.sample().grapple).toBe(true)
  unbind()
  expect(target.releasePointerCapture).toHaveBeenLastCalledWith(4)
  expect(css.get('user-select')).toBe('text')
  expect(css.get('-webkit-touch-callout')).toBe('')
  expect(send('selectstart')).toBe(true)
  send('pointerdown')
  expect(controls.sample().grapple).toBe(false)
  controls.dispose()
})

test('key remap, short virtual tap and analog touch share one input snapshot', () => {
  const { controls, canvas, key, blur } = setup()
  expect(key('keydown', 'KeyW')).toBe(false)
  expect(key('keydown', 'KeyI')).toBe(true)
  controls.press('jump', true)
  controls.press('jump', false)
  controls.move(0.7, 0)
  expect(controls.sample()).toMatchObject({ z: -1, x: 0.7, jump: true })
  expect(controls.sample().jump).toBe(false)
  key('keyup', 'KeyI')
  controls.press('grapple', true)
  expect(controls.sample()).toMatchObject({ z: 0, grapple: true })
  blur()
  expect(controls.sample()).toMatchObject({ x: 0, grapple: false })
  controls.dispose()
  expect(key('keydown', 'KeyI')).toBe(false)
  expect(canvas.style.touchAction).toBe('auto')
})

test('camera drag ignores secondary pointer input and stops at capture loss', () => {
  const { controls, pointer } = setup()
  expect(controls.looking).toBe(false)
  pointer('pointerdown', 1, 100, 100)
  expect(controls.looking).toBe(true)
  pointer('pointermove', 2, 120, 0)
  expect(controls.yaw).toBe(0)
  pointer('pointermove', 1, 150, 500)
  expect(controls.yaw).toBeCloseTo(-0.25)
  expect(controls.pitch).toBe(1.3)
  pointer('lostpointercapture', 1, 150, 500)
  expect(controls.looking).toBe(false)
  pointer('pointermove', 1, 0, 0)
  expect(controls.yaw).toBeCloseTo(-0.25)
  controls.dispose()
})

test('standard gamepad axes, dead zone, actions and reel triggers', () => {
  const buttons = Array.from({ length: 16 }, (_, i) => ({ pressed: [0, 2, 5, 7].includes(i) }))
  const { controls } = setup(() => [null, { mapping: 'standard', axes: [0.12, -0.92, 0.4, 0], buttons }])
  const input = controls.sample(0.1)
  expect(input).toMatchObject({ x: 0, z: -0.92, jump: true, climb: true, grapple: true, reel: 1 })
  expect(input.yaw).toBeCloseTo(-0.112)
  controls.dispose()
})

test('Flip captures its own tap direction independently of the next grind and steering', () => {
  const { controls, key, blur } = setup(undefined, { grind: ['KeyG'], flip: ['KeyF'] })
  key('keydown', 'KeyD')
  key('keydown', 'ArrowLeft')
  key('keydown', 'KeyF')
  key('keyup', 'ArrowLeft')
  key('keydown', 'KeyG')
  expect(controls.sample()).toMatchObject({
    x: 1,
    flip: true,
    flipX: -1,
    grind: true,
    grindX: 1,
    reel: 0,
  })
  key('keydown', 'KeyF')
  expect(controls.sample()).toMatchObject({ flip: false, grind: true })
  key('keyup', 'KeyF')
  key('keydown', 'KeyF')
  key('keyup', 'KeyF')
  key('keyup', 'KeyD')
  expect(controls.sample()).toMatchObject({ x: 0, flip: true, flipX: 1 })
  expect(controls.sample()).not.toHaveProperty('flipX')
  key('keydown', 'KeyF')
  blur()
  expect(controls.sample().flip).toBe(false)
  controls.dispose()
})

test('a touch Flip uses the stick at press time and fires only once until released', () => {
  const { controls } = setup(undefined, { flip: [] })
  const stick = touchTarget()
  const flip = touchTarget()
  controls.bindStick(stick.element)
  controls.bindButton(flip.element, 'flip')
  stick.send('pointerdown', 1, 35, 45)
  flip.send('pointerdown', 2)
  stick.send('pointerup', 1)
  flip.send('pointerup', 2)
  expect(controls.sample()).toMatchObject({ x: 0, z: 0, flip: true, flipX: -1 })
  stick.send('pointerdown', 1, 70, 25)
  flip.send('pointerdown', 2)
  stick.send('pointermove', 1, 100, 60)
  expect(controls.sample()).toMatchObject({ x: 1, flip: true, flipX: 0 })
  expect(controls.sample().flip).toBe(false)
  flip.send('pointercancel', 2)
  flip.send('pointerdown', 3)
  expect(controls.sample()).toMatchObject({ flip: true, flipX: 1 })
  controls.dispose()
})

test('west face button and F stay climb and reel unless the host opts into Flip', () => {
  const buttons = Array.from({ length: 16 }, (_, i) => ({ pressed: i === 2 || i === 15 }))
  const pad = () => [{ mapping: 'standard', axes: [-0.75, 0], buttons }]
  const ordinary = setup(pad, { grind: [] })
  ordinary.key('keydown', 'KeyF')
  const plain = ordinary.controls.sample()
  expect(plain).toMatchObject({ climb: true, reel: -1 })
  expect(plain).not.toHaveProperty('flip')
  expect(plain).not.toHaveProperty('flipX')
  ordinary.controls.dispose()

  const { controls } = setup(pad, { flip: ['KeyF'] })
  expect(controls.sample()).toMatchObject({ flip: true, flipX: 1, climb: false })
  buttons[15].pressed = false
  expect(controls.sample().flip).toBe(false)
  buttons[2].pressed = false
  controls.sample()
  buttons[2].pressed = true
  expect(controls.sample()).toMatchObject({ flip: true, flipX: -1 })
  controls.dispose()
})

test('spin keys capture two fast taps, ignore holds and discard pending turns on blur', () => {
  const { controls, key, blur } = setup(undefined, { spinLeft: ['KeyZ'], spinRight: ['KeyX'] })
  const tap = (code: string) => {
    expect(key('keydown', code)).toBe(true)
    key('keyup', code)
  }
  tap('KeyZ')
  tap('KeyZ')
  expect(controls.sample().spin).toBe(-2)
  expect(controls.sample().spin).toBeUndefined()
  key('keydown', 'KeyX')
  expect(controls.sample().spin).toBe(1)
  key('keydown', 'KeyX')
  expect(controls.sample().spin).toBeUndefined()
  key('keyup', 'KeyX')
  tap('KeyX')
  tap('KeyZ')
  expect(controls.sample().spin).toBeUndefined()
  tap('KeyX')
  blur()
  expect(controls.sample().spin).toBeUndefined()
  controls.dispose()
  expect(key('keydown', 'KeyZ')).toBe(false)
})

test('touch spin presses combine with Flip and Grind and never repeat on drag', () => {
  const { controls } = setup(undefined, { spinRight: [], flip: [], grind: [] })
  const spin = touchTarget()
  const flip = touchTarget()
  const grind = touchTarget()
  controls.bindButton(spin.element, 'spinRight')
  controls.bindButton(flip.element, 'flip')
  controls.bindButton(grind.element, 'grind')
  spin.send('pointerdown', 1)
  spin.send('pointerup', 1)
  spin.send('pointerdown', 2)
  controls.move(-1, 0)
  flip.send('pointerdown', 3)
  flip.send('pointerup', 3)
  controls.move(1, -1)
  grind.send('pointerdown', 4)
  expect(controls.sample()).toMatchObject({ spin: 2, flipX: -1, grindX: 1, grindZ: -1 })
  spin.send('pointermove', 2, 150, 50)
  expect(controls.sample().spin).toBeUndefined()
  spin.send('pointercancel', 2)
  spin.send('pointerdown', 5)
  expect(controls.sample().spin).toBe(1)
  controls.dispose()
})

test('standard gamepad shoulders opt in separately and only fire on a fresh press', () => {
  const buttons = Array.from({ length: 16 }, (_, i) => ({ pressed: i === 4 || i === 5 }))
  const pad = () => [{ mapping: 'standard', axes: [], buttons }]
  const ordinary = setup(pad)
  expect(ordinary.key('keydown', 'KeyZ')).toBe(false)
  const plain = ordinary.controls.sample()
  expect(plain).toMatchObject({ walk: true, grapple: true })
  expect(plain).not.toHaveProperty('spin')
  ordinary.controls.dispose()
  const one = setup(pad, { spinLeft: [] })
  expect(one.controls.sample()).toMatchObject({ walk: false, grapple: true, spin: -1 })
  one.controls.dispose()
  const { controls, key } = setup(pad, {
    spinLeft: ['AltLeft'],
    spinRight: ['KeyQ'],
    flip: [],
    grind: [],
  })
  expect(controls.sample().spin).toBeUndefined()
  buttons[4].pressed = buttons[5].pressed = false
  controls.sample()
  for (const [i, direction] of [
    [4, -1],
    [5, 1],
  ]) {
    buttons[i].pressed = buttons[2].pressed = buttons[3].pressed = true
    expect(controls.sample()).toMatchObject({
      walk: false,
      grapple: false,
      spin: direction,
      flip: true,
      grind: true,
    })
    expect(controls.sample().spin).toBeUndefined()
    buttons[i].pressed = buttons[2].pressed = buttons[3].pressed = false
    controls.sample()
  }
  key('keydown', 'KeyQ')
  expect(controls.sample()).toMatchObject({ spin: 1, grapple: false })
  key('keydown', 'AltLeft')
  expect(controls.sample()).toMatchObject({ spin: -1, walk: false })
  controls.dispose()
})

test('a short grind chord remembers its direction without steering on release', () => {
  const { controls, key, blur } = setup(undefined, { grind: ['KeyG'] })
  key('keydown', 'ArrowLeft')
  expect(key('keydown', 'KeyG')).toBe(true)
  key('keyup', 'ArrowLeft')
  key('keyup', 'KeyG')
  expect(controls.sample()).toMatchObject({ x: 0, grind: true, grindX: -1, grindZ: 0 })
  expect(controls.sample()).toMatchObject({ x: 0, grind: false })
  controls.move(0.82, -0.55)
  controls.press('grind', true)
  controls.move(0, 0)
  controls.press('grind', false)
  expect(controls.sample()).toMatchObject({ x: 0, z: 0, grind: true, grindX: 0.82, grindZ: -0.55 })
  controls.press('grind', true)
  blur()
  expect(controls.sample()).toMatchObject({ x: 0, grind: false })
  controls.dispose()
})

test('keyboard grind can be pressed first and arrows can choose a trick while pushing', () => {
  const { controls, key } = setup(undefined, { grind: ['KeyG'], forward: ['KeyW', 'ArrowUp'] })
  key('keydown', 'KeyW')
  key('keydown', 'KeyG')
  key('keydown', 'ArrowRight')
  key('keyup', 'ArrowRight')
  key('keyup', 'KeyG')
  expect(controls.sample()).toMatchObject({ x: 0, z: -1, grind: true, grindX: 1, grindZ: 0 })
  key('keydown', 'KeyG')
  expect(controls.sample()).toMatchObject({ grindX: 0, grindZ: -1 })
  key('keydown', 'ArrowLeft')
  key('keydown', 'ArrowDown')
  expect(controls.sample()).toMatchObject({ grindX: -1, grindZ: 1 })
  controls.clear()
  key('keydown', 'KeyG')
  key('keyup', 'KeyG')
  expect(controls.sample()).toMatchObject({ grindX: 0, grindZ: 0 })
  controls.dispose()
})

test('touch stick can join a short Grind press before lift without leaving any steering', () => {
  const { controls } = setup(undefined, { grind: [] })
  const stick = touchTarget()
  const grind = touchTarget()
  controls.bindStick(stick.element)
  controls.bindButton(grind.element, 'grind')
  grind.send('pointerdown', 2)
  stick.send('pointerdown', 1)
  stick.send('pointermove', 1, 30, 30)
  stick.send('pointerup', 1)
  grind.send('pointerup', 2)
  const sample = controls.sample()
  expect(sample).toMatchObject({ grind: true, x: 0, z: 0 })
  expect(sample.grindX).toBeCloseTo(-Math.SQRT1_2)
  expect(sample.grindZ).toBeCloseTo(-Math.SQRT1_2)
  expect(controls.sample()).toMatchObject({ grind: false, x: 0, z: 0 })
  controls.dispose()
})

test('Ollie and exit taps each survive a full press and release between two snapshots', () => {
  const { controls, key, blur } = setup(undefined, { exitRail: ['KeyE'] })
  for (const [action, code] of [
    ['jump', 'Space'],
    ['exitRail', 'KeyE'],
  ] as const) {
    const button = touchTarget()
    controls.bindButton(button.element, action)
    for (const tap of [
      () => {
        key('keydown', code)
        key('keyup', code)
      },
      () => {
        button.send('pointerdown')
        button.send('pointerup')
      },
    ]) {
      tap()
      expect(controls.sample()[action]).toBe(true)
      expect(controls.sample()[action]).toBe(false)
      tap()
      blur()
      expect(controls.sample()[action]).toBe(false)
    }
    key('keydown', code)
    expect(controls.sample()[action]).toBe(true)
    expect(controls.sample()[action]).toBe(true)
    key('keyup', code)
    expect(controls.sample()[action]).toBe(false)
  }
  controls.dispose()
})

test('gamepad rail selection prefers a complete D-pad direction over a pushing stick', () => {
  const buttons = Array.from({ length: 16 }, (_, i) => ({ pressed: [1, 3, 15].includes(i) }))
  const getGamepads = () => [{ mapping: 'standard', axes: [-0.6, -0.75], buttons }]
  const ordinary = setup(getGamepads)
  const plain = ordinary.controls.sample()
  expect(plain).toMatchObject({ x: -0.6, z: -0.75, dive: true })
  for (const field of ['grind', 'grindX', 'grindZ', 'exitRail']) expect(plain).not.toHaveProperty(field)
  ordinary.controls.dispose()
  const { controls } = setup(getGamepads, { grind: [], exitRail: [] })
  expect(controls.sample()).toMatchObject({ z: -0.75, grindX: 1, grindZ: 0, exitRail: true })
  buttons[1].pressed = false
  buttons[12].pressed = true
  expect(controls.sample()).toMatchObject({ grindX: 1, grindZ: -1, exitRail: false })
  buttons[12].pressed = buttons[15].pressed = false
  buttons[13].pressed = true
  expect(controls.sample()).toMatchObject({ grindX: 0, grindZ: 1 })
  buttons[13].pressed = false
  expect(controls.sample()).toMatchObject({ grindX: -0.6, grindZ: -0.75 })
  controls.dispose()
})

test('north face button and D-pad only join the stick when rail controls are enabled', () => {
  const buttons = Array.from({ length: 16 }, (_, i) => ({ pressed: i === 3 || i === 14 }))
  const getGamepads = () => [{ mapping: 'standard', axes: [0.6, 0], buttons }]
  const ordinary = setup(getGamepads)
  expect(ordinary.key('keydown', 'KeyG')).toBe(false)
  expect(ordinary.controls.sample().x).toBe(0.6)
  expect(ordinary.controls.sample().grind).toBeUndefined()
  ordinary.controls.dispose()

  const { controls } = setup(getGamepads, { grind: ['KeyG'] })
  expect(controls.sample()).toMatchObject({ x: -1, grind: true, grindX: -1 })
  buttons[14].pressed = false
  buttons[15].pressed = true
  expect(controls.sample()).toMatchObject({ x: 1, grind: true, grindX: 1 })
  buttons[15].pressed = false
  expect(controls.sample()).toMatchObject({ x: 0.6, grind: true, grindX: 0.6 })
  buttons[3].pressed = false
  expect(controls.sample()).toMatchObject({ x: 0.6, grind: false })
  controls.dispose()
})

test('browser permissions policy can block a gamepad without disabling the keyboard', () => {
  const denied = vi.fn(() => {
    throw new DOMException('Denied', 'SecurityError')
  })
  const { controls, key } = setup(denied)
  key('keydown', 'Space')
  expect(controls.sample().jump).toBe(true)
  controls.sample()
  expect(denied).toHaveBeenCalledTimes(1)
  controls.dispose()
})
