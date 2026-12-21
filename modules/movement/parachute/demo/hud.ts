import { MathUtils } from 'three'
import { target, type Jump } from './jump'

export function jumpPanel(overlay: HTMLElement, run: Jump, activate: () => void) {
  const panel = document.createElement('div')
  panel.style.cssText =
    'position:absolute;top:max(12px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);text-align:center;pointer-events:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;color:#f2fbff;font:650 13px/1.2 system-ui,sans-serif;font-variant-numeric:tabular-nums;white-space:nowrap'
  const glass =
    'background:#081d31eb;box-shadow:0 3px 10px #102c4926;border:1px solid #dcf5ff50;border-radius:14px;'
  const bar = document.createElement('div')
  bar.style.cssText =
    glass +
    'display:flex;align-items:center;justify-content:center;gap:clamp(7px,1.9vw,16px);min-height:40px;padding:5px 10px'
  const label = document.createElement('span'),
    height = document.createElement('span'),
    speed = document.createElement('span')
  label.style.color = '#83ffe1'
  const action = document.createElement('button')
  action.type = 'button'
  action.style.cssText =
    'pointer-events:auto;touch-action:manipulation;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;font:750 14px system-ui,sans-serif;min-height:44px;min-width:80px;color:#06282c;background:#75f5d3;border:0;border-radius:9px;padding:0 12px'
  action.onclick = activate
  action.oncontextmenu = () => false
  const cue = document.createElement('div')
  cue.style.cssText = glass + 'width:max-content;margin:5px auto 0;font-size:12px;padding:6px 12px'
  const gauge = document.createElement('div')
  gauge.style.cssText =
    'position:relative;margin:7px auto 0;width:205px;height:8px;border:2px solid #11283ad9;border-radius:10px;background:linear-gradient(90deg,#234467 0% 52%,#51ffc5 52% 68%,#ffae43 68% 83%,#fc5041 83%);box-shadow:0 2px 6px #0f314029'
  const cursor = document.createElement('div')
  cursor.style.cssText =
    'position:absolute;top:50%;transform:translate(-50%,-50%);border-radius:4px;background:#fff;width:5px;height:17px;box-shadow:0 0 0 1px #102d42'
  gauge.append(cursor)
  bar.append(label, height, speed, action)
  panel.append(bar, gauge, cue)
  const touch = overlay.querySelector<HTMLElement>('#touch')
  const pull = touch?.querySelector('button[data-action="jump"]')
  const coarse = matchMedia('(any-pointer: coarse)')
  overlay.append(panel)
  const put = (el: Element, text: string) => {
    if (el.textContent !== text) el.textContent = text
  }
  return () => {
    const { state: s, demo } = run
    const ready = s.phase === 'packed',
      free = s.phase === 'freefall',
      done = run.done()
    const score = run.score()
    const phone = coarse.matches
    const extra = phone ? 'Flare' : 'S'
    if (touch) touch.style.visibility = ready || done ? 'hidden' : ''
    if (pull) put(pull, free ? 'Open chute' : 'Flare')
    action.hidden = !ready && !done && (!free || phone)
    put(action, ready ? 'Jump' : done ? 'Jump again' : 'Open chute')
    label.hidden = free && !phone && innerWidth < 440
    put(
      label,
      ready
        ? 'Exit · 560 m'
        : free
          ? 'Freefall'
          : s.phase === 'opening'
            ? 'Opening'
            : s.phase === 'canopy'
              ? 'Canopy'
              : s.phase === 'landed'
                ? 'Landed'
                : 'Crash',
    )
    speed.hidden = ready || done
    put(speed, Math.round(s.velocity.length() * 3.6) + ' km/h')
    height.hidden = ready || (done && !score)
    height.style.color = score ? '#ffda88' : '#fff'
    put(height, score ? score.points + ' pts' : Math.round(s.clearance) + ' m')
    const margin = s.position.y - demo.windowY
    const guide = demo.replay === 'running'
    gauge.hidden = !free || margin > 105
    if (!gauge.hidden) cursor.style.left = MathUtils.clamp(60 - margin, 0, 100) + '%'
    let tip = ''
    if (free) {
      if (guide) tip = s.time < 4 ? 'Steer to take over' : ''
      else if (margin < -8) tip = 'Late · Open now'
      else if (margin <= 8) tip = 'Pull now!'
      else if (margin <= 105) tip = (demo.rate < 1 ? '0.35×  ·  ' : '') + 'Pull in the green'
      else if (s.time < 5) tip = phone ? 'Steer with the stick' : 'A/D steer  ·  W dive  ·  E open'
    } else if (done) {
      tip = score
        ? score.distance.toFixed(1) + ' m from center'
        : s.phase === 'crash'
          ? s.sinceDeploy === 0
            ? 'No pull'
            : s.inflation < 1
              ? 'Late pull'
              : s.position.y <= 1.05
                ? 'Water landing'
                : 'Hard landing'
          : 'Touchdown'
    } else if (s.phase === 'canopy') {
      const dx = target.x - s.position.x,
        dz = target.z - s.position.z
      const turn = Math.atan2(dx, -dz) - s.heading
      const angle = Math.atan2(Math.sin(turn), Math.cos(turn))
      const direction = Math.abs(angle) < 0.13 ? '↑' : angle < 0 ? '←' : '→'
      tip =
        s.clearance < 5
          ? 'Hold ' + extra + ' to brake'
          : demo.scoreLanding
            ? direction + '  ' + Math.round(Math.hypot(dx, dz)) + ' m to target'
            : phone
              ? 'Steer with the stick'
              : 'A/D steer  ·  S brake'
    }
    cue.hidden = !tip
    cue.style.color = free && Math.abs(margin) <= 8 ? '#81ffe3' : '#fff'
    put(cue, tip)
  }
}
