import type { Action, createInput } from '../../../../packages/core/input'
import type { Depot } from './depot'

import '../../../../apps/playground/instruments.css'
export const views = ['Follow', 'Side', 'Forks', 'Above']

export function panel(
  overlay: HTMLElement,
  input: ReturnType<typeof createInput>,
  depot: Depot,
  cycle: () => void,
) {
  const root = document.createElement('div')
  root.className = 'om-instruments'
  const task = document.createElement('div')
  task.className = 'task plate'
  const title = document.createElement('strong'),
    hint = document.createElement('span')
  task.append(title, hint)
  const pad = document.createElement('div')
  pad.className = 'pad plate'
  root.append(task, pad)
  overlay.append(root)
  function button(parent: HTMLElement, name: string, style: string) {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = style
    b.setAttribute('aria-label', name)
    b.oncontextmenu = () => false
    parent.append(b)
    return b
  }
  const cam = button(root, 'Camera', 'camera plate')
  cam.title = 'Switch camera'
  cam.onclick = cycle
  const caption = document.createElement('strong'),
    view = document.createElement('span')
  caption.textContent = 'Camera'
  cam.append(caption, view)
  const level = button(root, 'Level forks', 'level plate')
  level.textContent = 'Level'
  const unlevel = input.bindButton(level, 'sprint')
  const minus = button(pad, 'Decrease', 'sign minus')
  minus.textContent = '−'
  const settings: [string, string, Action, Action][] = [
    ['Lift', 'Q E', 'reelOut', 'reelIn'],
    ['Tilt', 'F R', 'walk', 'grapple'],
    ['Forks', 'Z X', 'grind', 'climb'],
    ['Reach', 'G T', 'dive', 'jump'],
  ]
  const modes = settings.map(([name, keys], i) => {
    const mode = button(pad, name, 'mode')
    const value = document.createElement('b'),
      keysLabel = document.createElement('span')
    keysLabel.className = 'keys'
    keysLabel.textContent = ' · ' + keys
    mode.append(name, keysLabel, value)
    mode.onclick = () => {
      select(i)
      mode.blur()
    }
    return { mode, value }
  })
  const plus = button(pad, 'Increase', 'sign plus')
  plus.textContent = '+'
  let release: (() => void)[] = []
  function select(i: number) {
    release.forEach((fn) => fn())
    const [name, , less, more] = settings[i]
    minus.title = 'Decrease ' + name.toLowerCase()
    plus.title = 'Increase ' + name.toLowerCase()
    modes.forEach(({ mode }, idx) => mode.setAttribute('aria-pressed', String(idx === i)))
    release = [input.bindButton(minus, less), input.bindButton(plus, more)]
  }
  select(0)
  const phone = matchMedia('(any-pointer:coarse)')
  function update(el: HTMLElement, text: string) {
    if (el.textContent !== text) el.textContent = text
  }
  const shortcuts: Record<string, string> = {
    insert: 'W',
    lift: 'E',
    carry: 'W',
    raise: 'E',
    level: 'Space',
    approach: 'W',
    extend: 'T',
    lower: 'Q',
    clear: 'G / S',
    space: 'Z',
    low: 'Q',
  }
  function paint(camera: number) {
    const {
      status: t,
      truck: { state: s },
    } = depot
    const label = t.delivered ? 'Delivered' : t.replay === 'running' ? 'Demo' : t.task.name
    update(title, label + '  ·  #' + t.active.id + (t.load ? '  ·  Loaded' : ''))
    const key =
      t.stage === 'space' && s.spread < 0.36
        ? 'X'
        : t.stage === 'raise' && t.hint.startsWith('Lower')
          ? 'Q'
          : shortcuts[t.stage]
    const help =
      phone.matches || !key || t.replay === 'running' || t.hint.startsWith('Let') ? '' : key + '  ·  '
    update(hint, help + t.hint)
    update(view, views[camera])
    level.hidden = Math.abs(s.tilt) < 0.001 && !level.hasAttribute('data-om-held')
    update(modes[0].value, s.height.toFixed(2) + ' m')
    update(modes[1].value, (Math.round((s.tilt * 1800) / Math.PI) / 10).toFixed(1) + '°')
    update(modes[2].value, s.spread.toFixed(2) + ' m')
    update(modes[3].value, s.reach.toFixed(2) + ' m')
  }
  return {
    paint,
    select,
    dispose() {
      release.forEach((fn) => fn())
      unlevel()
      root.remove()
    },
  }
}
