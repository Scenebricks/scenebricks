import type { createInput, Action } from '../../packages/core'
import type { Configuration } from './types'
export function touch(
  overlay: HTMLElement,
  input: ReturnType<typeof createInput>,
  config: Configuration,
  labels: Partial<Record<Action, string>> = {},
) {
  const touch = document.createElement('div')
  touch.id = 'touch'
  const stick = document.createElement('div')
  stick.id = 'stick'
  const dot = document.createElement('i')
  stick.append(dot)
  function move(e: PointerEvent) {
    if (!stick.hasPointerCapture(e.pointerId)) return
    const rect = stick.getBoundingClientRect()
    const x = e.clientX - rect.left - rect.width / 2,
      z = e.clientY - rect.top - rect.height / 2
    const scale = 1 / Math.max(31, Math.hypot(x, z))
    input.move(x * scale, z * scale)
    dot.style.transform = 'translate(' + x * scale * 26 + 'px,' + z * scale * 26 + 'px)'
  }
  stick.onpointerdown = (e) => {
    stick.setPointerCapture(e.pointerId)
    move(e)
  }
  stick.onpointermove = move
  stick.onlostpointercapture = () => {
    input.move(0, 0)
    dot.style.transform = ''
  }
  const buttons = document.createElement('section')
  const actions: Action[] = ['jump', 'sprint']
  if (config['wall-climb']) actions.push('climb')
  if (config['rope-swing']) actions.push('grapple', 'reelIn', 'reelOut')
  if (config.swimming) actions.push('dive')
  for (const action of actions) {
    const button = document.createElement('button')
    button.textContent =
      labels[action] ?? action.replace('reelIn', 'Reel +').replace('reelOut', 'Reel −')
    button.onpointerdown = (e) => {
      button.setPointerCapture(e.pointerId)
      input.press(action, true)
    }
    button.onlostpointercapture = () => input.press(action, false)
    buttons.append(button)
  }
  touch.append(stick, buttons)
  overlay.replaceChildren(touch)
}
