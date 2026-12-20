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
  const unbind = [
    input.bindStick(stick, (x, z) => {
      dot.style.transform = `translate(${x * 80}%, ${z * 80}%)`
    }),
  ]
  const left = document.createElement('div')
  const reel = document.createElement('section')
  const buttons = document.createElement('section')
  left.append(reel, stick)
  const actions: Action[] = []
  if (config.swimming) actions.push('dive')
  if (config['wall-climb']) actions.push('climb')
  if (config['rope-swing']) actions.push('reelOut', 'reelIn', 'grapple')
  if (config['rail-grind']) actions.push('exitRail', 'grind')
  if (labels.flip) actions.push('flip')
  actions.push('sprint', 'jump')
  for (const action of actions) {
    const button = document.createElement('button')
    button.type = 'button'
    button.dataset.action = action
    button.textContent =
      labels[action] ?? action.replace('reelIn', 'Reel +').replace('reelOut', 'Reel −')
    unbind.push(input.bindButton(button, action))
    const group = action === 'reelIn' || action === 'reelOut' ? reel : buttons
    group.append(button)
  }
  touch.append(left, buttons)
  overlay.replaceChildren(touch)
  return () => unbind.forEach((release) => release())
}
