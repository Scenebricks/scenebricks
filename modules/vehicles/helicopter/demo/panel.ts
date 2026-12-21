import type { createInput } from '../../../../packages/core/input'
import { instrumentFrame } from '../../../../apps/playground/instruments'
import type { Run } from './run'

export const views = ['Follow', 'Side', 'Above']
export function panel(
  overlay: HTMLElement,
  input: ReturnType<typeof createInput>,
  run: Run,
  cycle: () => void,
  assist: () => void,
) {
  const { root, button, task, title, hint, view, pad, update } = instrumentFrame(overlay, cycle)
  const info = document.createElement('div')
  info.append(title, hint)
  task.prepend(info)
  task.style.cssText = 'display:flex;align-items:center;gap:7px;padding:5px 5px 5px 9px'
  const action = button(task, 'Hook', 'step')
  action.onclick = assist
  action.style.cssText = 'color:#09252d;background:#83f5dc;min-width:58px'
  action.title = 'Run the indicated step · Space'
  pad.className = 'plate flight-pad'
  pad.style.cssText =
    'position:absolute;right:0;bottom:0;display:grid;grid-template-columns:repeat(3,clamp(45px,15vw,80px));gap:3px;padding:4px'
  const buttons = [
    ['Up', 'R', 'reelIn'],
    ['Left', 'Q', 'walk'],
    ['Reel', 'T', 'climb'],
    ['Down', 'F', 'reelOut'],
    ['Right', 'E', 'grapple'],
    ['Out', 'G', 'dive'],
  ] as const
  const release = buttons.map(([name, key, binding]) => {
    const b = button(pad, name, 'mode')
    b.style.padding = '0'
    const text = document.createElement('b'),
      k = document.createElement('span')
    text.textContent = name
    k.className = 'keys'
    k.textContent = key
    b.append(text, k)
    return input.bindButton(b, binding)
  })
  const narrow = matchMedia('(max-width:560px)')
  let compact: boolean | undefined
  function paint(mode: number) {
    const {
      status: t,
      helicopter: { state: s },
    } = run
    if (compact !== narrow.matches) {
      compact = narrow.matches
      // Keep the falling crate visible between both thumbs.
      pad.style.gridTemplateColumns = compact ? 'repeat(2,clamp(44px,13vw,62px))' : 'repeat(3,80px)'
      Array.from(pad.children, (b, i) => {
        ;(b as HTMLElement).style.order = String(compact ? [0, 2, 4, 1, 3, 5][i] : i)
      })
    }
    update(view, views[mode])
    const alt = s.altitude.toFixed(1),
      length = s.line.toFixed(1)
    const distance = Math.round(t.distance)
    update(
      title,
      narrow.matches
        ? alt + ' m · ' + distance + ' m'
        : 'Alt ' + alt + ' m · Cable ' + length + ' m · Target ' + distance + ' m',
    )
    update(hint, t.hint)
    if (action.textContent !== t.command) {
      update(action, t.command)
      action.setAttribute('aria-label', t.command)
      action.hidden = !t.command
    }
  }
  return {
    paint,
    dispose() {
      release.forEach((fn) => fn())
      root.remove()
    },
  }
}
