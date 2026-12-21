import type { Action, createInput } from '../../packages/core/input'
import './instruments.css'

type Control = [label: string, keys: string, decrease: Action, increase: Action]
export function instrumentFrame(overlay: HTMLElement, cycle: () => void) {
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
  const phone = matchMedia('(any-pointer:coarse)')
  function update(el: HTMLElement, text: string) {
    if (el.textContent !== text) el.textContent = text
  }
  return { root, button, task, title, hint, view, pad, phone, update }
}

/** A single shared hold pair controls the selected hydraulic function. */
export function instruments(
  overlay: HTMLElement,
  input: ReturnType<typeof createInput>,
  cycle: () => void,
  settings: [Control, Control, Control, Control],
) {
  const frame = instrumentFrame(overlay, cycle)
  const { root, button, pad } = frame
  const minus = button(pad, 'Decrease', 'sign minus')
  minus.textContent = '−'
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
  return {
    ...frame,
    modes,
    select,
    dispose() {
      release.forEach((fn) => fn())
      root.remove()
    },
  }
}
