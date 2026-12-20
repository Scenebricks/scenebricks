import { flipFor, type Aerial, type createSkateboard } from '../../skateboard'
import { trickLabel } from '../../skateboard/demo/tricks'
import type { GrindState } from '../index'
import { liftSign, trickFor, moves, type Direction, type Stance } from '../tricks'
import { takeoff, type Approach } from './replay'
import { starts, type SkatePark } from '../../../environment/skate-park'

/** Keep the central drag surface, the stick and the trick button unobstructed. */
export function grindHud(
  overlay: HTMLElement,
  practice: (approach: Approach, choice?: Direction, flip?: Aerial) => void,
  park: SkatePark,
  transfer: (side: -1 | 1) => void,
) {
  const touch = matchMedia('(any-pointer: coarse)')
  const compact = matchMedia('(max-width: 420px)')
  const landscape = matchMedia('(max-height: 350px) and (min-width: 430px)')
  const exit = overlay.querySelector<HTMLButtonElement>('[data-action="exitRail"]')
  const tuck = overlay.querySelector<HTMLButtonElement>('[data-action="sprint"]')
  const panel = document.createElement('div')
  const card = `
    position:absolute;background:rgba(9,25,40,.91);border:1px solid #fff3;box-shadow:0 3px 12px #13233b30;
    border-radius:12px;color:white;white-space:nowrap;pointer-events:none;-webkit-touch-callout:none;
    user-select:none;-webkit-user-select:none;font:650 12px/1.4 system-ui;letter-spacing:.02em`
  panel.style.cssText = `${card};padding:7px clamp(8px,3vw,13px);font-size:clamp(11px,4vw,12px);
    top:max(12px,env(safe-area-inset-top));left:50%;translate:-50% 0`
  const row = document.createElement('div')
  row.style.cssText = 'display:flex;align-items:center;justify-content:center;gap:9px'
  const title = document.createElement('span')
  const value = document.createElement('span')
  value.style.cssText = 'color:#85ffda;font-variant-numeric:tabular-nums'
  const ride = document.createElement('button')
  ride.type = 'button'
  ride.textContent = 'Ride rail'
  ride.title = 'Automatic approach and ollie. Choose a trick in the air and balance when you land.'
  ride.style.cssText = `
    min-width:44px;min-height:44px;background:#80f3d6;border:none;border-radius:8px;pointer-events:auto;
    padding:0 clamp(8px,3vw,14px);color:#072e31;font:700 13px system-ui`
  ride.onclick = () => practice('straight')
  const side = document.createElement('button')
  side.type = 'button'
  side.textContent = 'Side entry'
  side.title = 'Ollie in from the left. Use rail assist to land on the bar.'
  side.style.cssText =
    ride.style.cssText + ';background:#153e44;color:#85ffda;border:1px solid #80f3d67a'
  side.onclick = () => practice('side')
  const action = document.createElement('button')
  action.type = 'button'
  action.style.cssText = ride.style.cssText
  action.onclick = () => practice('straight')
  const spine = document.createElement('button')
  spine.type = 'button'
  spine.textContent = 'Spine air'
  spine.title = 'Cross the spine and launch from the opposite wall. Queue a flip or spin.'
  spine.style.cssText = side.style.cssText
  spine.onclick = () => practice('side')
  const across = document.createElement('div')
  across.style.cssText = 'display:flex;gap:6px;justify-content:center'
  const hops = ([-1, 1] as const).map((dir) => {
    const hop = document.createElement('button')
    hop.type = 'button'
    hop.style.cssText = side.style.cssText + ';margin-top:5px;font-size:12px'
    hop.setAttribute('aria-label', dir < 0 ? 'Transfer left' : 'Transfer right')
    hop.textContent = touch.matches
      ? dir < 0
        ? '← Hop'
        : 'Hop →'
      : dir < 0
        ? '← Hop left'
        : 'Hop right →'
    hop.onclick = () => transfer(dir)
    across.append(hop)
    return hop
  })
  const guide = document.createElement('button')
  guide.type = 'button'
  guide.textContent = 'Tricks'
  guide.style.cssText = ride.style.cssText + ';background:#254050;color:white;border:1px solid #ffffff38'
  const grid = document.createElement('div')
  grid.style.cssText = 'display:grid;grid-template-columns:repeat(3,1fr);gap:4px'
  const menu = document.createElement('div')
  menu.style.cssText = `
    --space:clamp(2px,calc((100dvh - 300px) / 9),7px);
    text-align:center;margin-top:var(--space);color:#b5ccd6;
    max-height:calc(100dvh - 90px);overflow-y:auto;pointer-events:auto`
  const options = document.createElement('div')
  options.style.cssText = 'display:grid;gap:var(--space) 10px;align-items:center'
  menu.append(options)
  const grindLabel = document.createElement('div')
  grindLabel.textContent = touch.matches ? 'Grind + direction' : 'G + direction'
  function expand(open: boolean) {
    if (open) {
      fitMenu()
      // Remove the queue hint before laying out any first-frame tap targets.
      help()
    }
    menu.hidden = !open
    guide.setAttribute('aria-expanded', String(open))
    guide.textContent = open ? 'Close' : 'Tricks'
    overlay.querySelector('#touch')?.toggleAttribute('inert', open)
  }
  expand(false)
  guide.onclick = () => expand(!!menu.hidden)
  panel.onkeydown = (event) => {
    if (event.key === 'Escape') {
      expand(false)
      guide.focus()
    }
  }
  // The layout mirrors the stick. Launch the assisted approach with a
  // single-flight selection without modifying the host's default settings.
  for (const [i, arrow] of [...'↖↑↗←·→↙↓↘'].entries()) {
    const choice = { x: (i % 3) - 1, z: Math.floor(i / 3) - 1 }
    const { trick, noseSide } = trickFor(choice, 'Right')
    const button = document.createElement('button')
    button.type = 'button'
    button.setAttribute('aria-label', 'Start ' + trick + (choice.x ? ' ' + noseSide : ''))
    button.style.cssText = `
      min-height:44px;pointer-events:auto;padding:2px 4px;color:white;font:600 11px system-ui;
      border-radius:7px;border:1px solid #ffffff2b;background:#2d4e60`
    const icon = document.createElement('span')
    icon.style.cssText = 'display:block;color:#85ffda;font:700 16px/1.1 system-ui'
    icon.textContent = arrow
    button.append(icon, trick)
    button.onclick = () => {
      expand(false)
      practice('straight', choice)
    }
    grid.append(button)
  }
  const flips = document.createElement('div')
  flips.style.cssText = grid.style.cssText
  for (const x of [-1, 0, 1]) {
    const trick = flipFor(x)
    const button = document.createElement('button')
    button.type = 'button'
    button.style.cssText = side.style.cssText + ';padding:0 3px;font-size:11px'
    button.textContent = (x < 0 ? '← ' : x > 0 ? '→ ' : '') + trick
    button.setAttribute('aria-label', 'Start ' + trick)
    button.onclick = () => {
      expand(false)
      practice('straight', undefined, trick)
    }
    flips.append(button)
  }
  const label = document.createElement('div')
  options.append(grindLabel, grid, label, flips)
  // Put the three flips beside the grind grid on short landscape displays.
  // Each column is still a single thumb target per row at the same height.
  let split: boolean | undefined
  function fitMenu() {
    if (split === landscape.matches) return
    split = landscape.matches
    options.style.gridTemplate = split ? 'auto auto / 242px 138px' : 'auto / 1fr'
    options.style.gridAutoFlow = split ? 'column' : 'row'
    flips.style.gridTemplateColumns = split ? '1fr' : grid.style.gridTemplateColumns
    const keys = touch.matches ? 'Flip' : 'F'
    label.textContent =
      keys + ' + direction' + (split ? '' : touch.matches ? ' before Ollie' : ' before Space')
  }
  row.append(ride, side, guide, action, spine, title, value)
  panel.append(row)
  panel.append(menu)
  const hint = document.createElement('div')
  hint.style.cssText = 'text-align:center;color:#b7cad5;font-size:11px;margin-top:3px'
  panel.append(hint, across)
  const gauge = document.createElement('div')
  gauge.style.cssText = `${card};display:none;flex-direction:column;align-items:center;gap:clamp(5px,2vh,7px);
    padding:clamp(6px,2.5vh,9px) clamp(4px,1.1vw,7px);font-size:clamp(11px,1.75vw,12px);
    top:max(10vh,env(safe-area-inset-top))`
  const high = document.createElement('span')
  const low = document.createElement('span')
  high.textContent = 'Too high'
  low.textContent = 'Too low'
  gauge.append(high, low)
  overlay.append(panel, gauge)

  // One accessible gauge. A lateral lean moves the two-truck indicator
  // sideways. On the nose it raises or lowers the tail of the board.
  const meter = document.createElement('div')
  meter.setAttribute('role', 'meter')
  meter.setAttribute('aria-label', 'Balance')
  meter.setAttribute('aria-valuemin', '-100')
  meter.setAttribute('aria-valuemax', '100')
  const needle = document.createElement('div')
  needle.style.cssText = `
    position:absolute;translate:-50% -50%;
    background:white;border-radius:4px;border:2px solid #0e2333;box-shadow:0 1px 4px #0008`
  meter.append(needle)
  let layout = ''
  function arrange(state: GrindState, visible: boolean) {
    const { trick, noseSide, difficulty } = state
    const next = visible ? trick + noseSide + difficulty + touch.matches : ''
    if (next === layout) return
    layout = next
    const vertical = liftSign(state)
    meter.hidden = !visible
    gauge.style.display = visible && vertical ? 'flex' : 'none'
    if (!visible) {
      meter.removeAttribute('aria-valuenow')
      return
    }
    if (vertical) {
      if (meter.parentElement !== gauge) {
        gauge.insertBefore(meter, low)
        meter.style.cssText = `
          position:relative;width:9px;flex:1;border-radius:5px;
          background:linear-gradient(#fa6040,#ffa43f 20% var(--green-start),#32d6b0 var(--green-start)
            var(--green-end),#ffa43f var(--green-end) 80%,#fa6040)`
        needle.style.width = '28px'
        needle.style.height = '8px'
        needle.style.left = '50%'
      }
      gauge.style.left = vertical > 0 ? 'max(3vw,env(safe-area-inset-left))' : ''
      gauge.style.right = vertical < 0 ? 'max(3vw,env(safe-area-inset-right))' : ''
      // Reserve one extra shoulder row above the left stick. Short screens
      // still need a visible travel range between the two gauge captions.
      const controls =
        vertical > 0 ? 'clamp(88px,25vw,108px) + clamp(44px,11vh,50px)' : '2 * clamp(44px,11vh,50px)'
      gauge.style.bottom = touch.matches
        ? 'max(10vh,calc(' +
          controls +
          ' + clamp(6px,1.6vw,10px) + 8px + max(14px,env(safe-area-inset-bottom))))'
        : 'max(10vh,env(safe-area-inset-bottom))'
      const zone = difficulty === 'Easy' ? 27 : difficulty === 'Normal' ? 18 : 10.5
      meter.style.setProperty('--green-start', 50 - zone + '%')
      meter.style.setProperty('--green-end', 50 + zone + '%')
    } else if (meter.parentElement !== panel) {
      panel.append(meter)
      meter.style.cssText = `
        width:clamp(148px,24vw,230px);height:6px;position:relative;margin:8px 0 5px;border-radius:4px;
        background:linear-gradient(90deg,#ff7445 0 9%,#ffcc67 18%,#32d6b0 38% 49.4%,#083f4f 49.4% 50.6%,#32d6b0 50.6% 62%,#ffcc67 82%,#ff7445 91%)`
      needle.style.width = '5px'
      needle.style.height = '14px'
      needle.style.top = '50%'
    }
  }
  function balance(state: GrindState) {
    const visible = state.phase === 'grind' && state.difficulty !== 'Ridiculous'
    arrange(state, visible)
    if (!visible) return
    const vertical = liftSign(state)
    const amount = (vertical || 1) * state.balance
    if (vertical) needle.style.top = (1 - amount) * 50 + '%'
    else needle.style.left = (1 + amount) * 50 + '%'
    meter.setAttribute('aria-valuenow', String(Math.round(amount * 100)))
  }
  let last = '',
    lastCount = 0,
    landedTime = 0,
    resultTime = 0
  function show(text: string, detail = '') {
    if (last === text + detail) return
    last = text + detail
    panel.hidden = !text
    title.textContent = text
    value.hidden = !detail
    value.textContent = detail
  }
  function name({ trick, noseSide }: Stance) {
    return trick + (moves[trick].across ? (noseSide === 'Left' ? ' ←' : ' →') : '')
  }
  function help(text = '') {
    if (hint.textContent === text && hint.hidden === !text) return
    hint.textContent = text
    hint.hidden = !text
  }
  return (
    state: GrindState,
    board: ReturnType<typeof createSkateboard>['state'],
    preview: boolean,
    dt: number,
    practicing: boolean,
  ) => {
    const z = board.position.z
    const count = board.air.count + board.spin.count
    if (lastCount !== count) {
      landedTime = count > lastCount ? 1.45 : 0
      lastCount = count
    }
    landedTime = Math.max(0, landedTime - dt)
    const landed = landedTime > 0 && trickLabel(board, 'landed')
    const active = trickLabel(board, 'active')
    const next = trickLabel(board, 'queued')
    const stance = board.spin.switched ? ' · Switch' : ''
    const attached = state.phase === 'grind'
    const { line, pipe } = park
    const launch = starts[line]
    const vert = pipe.state.phase !== 'exit'
    const atStart =
      !preview &&
      !state.exit &&
      board.grounded &&
      board.speed < 0.05 &&
      !board.charge &&
      state.phase === 'ride' &&
      Math.hypot(board.position.x - launch.x, z - launch.z) < 0.6
    const lineStart = atStart && line !== 'Pier' && !vert
    action.hidden = !lineStart
    spine.hidden = !lineStart || line !== 'Bowl'
    hops[0].hidden = !attached || !state.leftRailId
    hops[1].hidden = !attached || !state.rightRailId
    const gap = attached && (state.leftRailId || state.rightRailId)
    if (exit && tuck && exit.hidden === attached) {
      exit.hidden = !attached
      tuck.hidden = attached
    }
    if (!state.exit) resultTime = 0
    balance(state)
    const offer = atStart && line === 'Pier'
    guide.hidden = side.hidden = ride.hidden = !offer
    title.hidden = offer && compact.matches
    if (!offer && !menu.hidden) expand(false)
    const chain = state.combo > 1 ? state.combo + '×  ' : ''
    const distance = state.comboDistance.toFixed(2) + ' m'
    if (!attached) help()
    if (lineStart) {
      const label =
        line === 'Stairs'
          ? 'Ride stairs'
          : line === 'Bowl'
            ? 'Drop in'
            : line === 'Big air'
              ? 'Start run'
              : 'Ride curves'
      if (action.textContent !== label) action.textContent = label
      show(line)
      help(
        next ||
          (line === 'Twin curves'
            ? 'Ollie + direction to transfer'
            : line === 'Big air'
              ? 'Queue a flip before the lip'
              : line === 'Stairs'
                ? 'Hold balance down the steps'
                : 'Roll through or launch a trick'),
      )
      return
    }
    if (vert) {
      show(
        active || next || landed || 'Halfpipe',
        pipe.state.phase === 'air'
          ? pipe.state.height.toFixed(1) + ' m above lip'
          : Math.abs(pipe.state.axialSpeed).toFixed(1) + ' m/s',
      )
      help(touch.matches ? 'Push to pump · Steer to leave' : 'W pump · A/D exit · Z/X spin · F flip')
      return
    }
    if (offer) {
      if (!menu.hidden) fitMenu()
      show(touch.matches ? 'or push ↑' : 'or hold W')
      if (menu.hidden)
        help(
          next
            ? next + ' · Ride rail'
            : touch.matches
              ? '↶ ↷   Tap for 180° · Twice for 360°'
              : 'Z / X   180° · Tap twice for 360°',
        )
      return
    }
    if (state.phase === 'grind') {
      const queued = state.queued
      const jump = touch.matches ? 'Ollie' : 'Space'
      const command = touch.matches ? 'Grind' : 'G'
      if (board.charge) {
        show(
          gap && state.autoCatch
            ? 'Steer + release to transfer'
            : !state.hopReady
              ? 'May miss rail'
              : state.autoCatch || queued
                ? 'Release to regrind'
                : 'Release + ' + command,
        )
      } else show(chain + state.trick + stance, distance)
      if (compact.matches && gap) {
        value.hidden = true
        if (next) title.textContent = next
        help()
      } else if (next)
        help(
          next +
            (queued ? ' → ' + name(queued) : '') +
            ' · ' +
            jump +
            (touch.matches ? ' / Exit' : ' / E'),
        )
      else if (queued) help('Next · ' + name(queued) + ' · ' + jump)
      else if (gap)
        help(state.autoCatch ? 'Steer + ' + jump + ' to transfer' : 'Press ' + command + ' in flight')
      else if (landed && !board.charge) help('✓ ' + landed)
      else if (!preview && !board.charge && !state.hopReady) help('End of rail')
      else if (!preview && !board.charge && state.combo < 2)
        help(
          touch.matches
            ? '↶ ↷ spin · Flip · Ollie to hop'
            : 'Z/X spin · F flip · Space hop · G switch · E exit',
        )
      else help()
    } else if (state.phase === 'bail') {
      show(state.exit === 'balance' ? 'Lost balance' : state.exit === 'stall' ? 'Stalled' : 'Bail')
    } else if (active) {
      show(active, state.armed || state.targetRailId ? '→ ' + name(state) : '')
    } else if (next) {
      show(next, preview ? 'Ready' : board.charge ? 'Release' : touch.matches ? 'Ollie' : 'Space')
      if (board.charge && !preview && z > 11.2 && Math.abs(board.position.x) < 0.7)
        help(z < takeoff + 0.27 ? 'Release now' : 'Release at yellow')
    } else if (landed && board.grounded) {
      show(landed + stance, state.exit === 'pop' ? 'Out · ' + distance : 'Landed')
    } else if (state.targetRailId && state.exit === 'pop') {
      show('Landing', state.targetRailId)
    } else if (state.targetRailId) {
      show(name(state), 'Rail assist')
    } else if (state.armed) {
      show(name(state), 'Ready')
    } else if (!board.grounded && !state.exit && (practicing || !state.autoCatch)) {
      show(touch.matches ? 'Grind' : 'G', '+ direction to choose')
    } else if ((state.exit === 'pop' || state.exit === 'end') && resultTime < 2.5) {
      resultTime += dt
      show(
        chain + (state.exit === 'pop' ? (board.grounded ? 'Pop out' : 'Ollie') : 'Rail cleared'),
        distance,
      )
    } else if (preview && (line === 'Bowl' || line === 'Big air')) {
      show(line, board.speed.toFixed(1) + ' m/s')
    } else if (preview) {
      show(
        board.grounded ? (board.charge ? 'Load' : 'Approach') : 'Ollie',
        practicing ? 'Get ready' : line === 'Pier' ? '0.85×' : '0.92×',
      )
    } else if (Math.abs(board.position.x) < 0.7 && z > 11.2 && board.grounded && board.velocity.z <= 0) {
      const action = touch.matches ? 'Ollie' : 'Space'
      if (board.charge) show(z < takeoff + 0.27 ? 'Release now' : 'Release at yellow', action)
      else if (z < 15.8) show('Hold ' + action)
      else show(touch.matches ? 'Push stick up' : 'Hold W to push')
    } else show('')
  }
}
