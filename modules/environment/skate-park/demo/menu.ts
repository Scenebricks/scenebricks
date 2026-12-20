import { lines, type Line } from '../index'

const cues: Record<Line, [string, string]> = {
  'Twin curves': ['Jump between rails', 'M3 18C3 4 14 19 14 5 M10 19C10 7 21 20 21 6'],
  Stairs: ['16 steps · 3 rails', 'M2 9h5v4h5v4h5v4h5 M3 3l18 11 M6 5v4 M17 12v4'],
  'Big air': ['High drop · kicker', 'M2 4v14h7l4-4 M6 7q9-9 16 4 M16 18h6v3'],
  Bowl: ['Concrete · 3.1 m deep', 'M2 7h3q1 11 7 11t7-11h3 M9 8q3-4 6 0'],
  Halfpipe: ['Vert · back to back', 'M2 4v5q0 10 8 10h4q8 0 8-10V4 M2 5h4 M18 5h4'],
  Pier: ['Flat rail · tricks', 'M2 9h20 M5 9v9 M19 9v9 M2 18h6 M16 18h6'],
}
export function parkMenu(overlay: HTMLElement, change: (name: Line) => void) {
  const picker = document.createElement('button')
  picker.type = 'button'
  picker.textContent = 'Park'
  picker.title = 'Choose a line'
  picker.setAttribute('aria-haspopup', 'dialog')
  const common =
    'border:1px solid #a6cdde52;color:white;background:#0c2236ed;border-radius:11px;min-height:44px;min-width:44px;padding:0 11px;font:650 13px system-ui;pointer-events:auto;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;touch-action:manipulation;'
  picker.style.cssText =
    common +
    'position:absolute;right:max(12px,env(safe-area-inset-right));top:max(12px,env(safe-area-inset-top));box-shadow:0 2px 6px #13233b22'
  const shade = document.createElement('div')
  shade.style.cssText =
    'position:absolute;inset:0;z-index:6;background:#05182675;backdrop-filter:blur(4px);overflow:auto;overscroll-behavior:contain;user-select:none;-webkit-user-select:none'
  const card = document.createElement('div')
  card.setAttribute('role', 'dialog')
  card.setAttribute('aria-label', 'Park lines')
  card.setAttribute('aria-modal', 'true')
  card.style.cssText =
    'position:relative;width:min(495px,calc(100% - 20px));margin:0 auto;background:#081e2df7;border:1px solid #ffffff3d;border-radius:17px;padding:10px 14px 14px;top:max(5px,50% - 139px);box-shadow:0 18px 48px #05121f69;'
  const title = document.createElement('div')
  title.style.cssText =
    'font:730 16px system-ui;display:flex;align-items:center;justify-content:space-between;margin-bottom:6px'
  title.textContent = 'Choose a line'
  const close = document.createElement('button')
  close.type = 'button'
  close.setAttribute('aria-label', 'Close park')
  close.textContent = '×'
  close.style.cssText = common + 'background:none;border:none;font-size:20px'
  const grid = document.createElement('div')
  grid.style.cssText =
    'display:grid;grid-template-columns:repeat(auto-fit,minmax(min(115px,44%),1fr));gap:7px'
  const options = lines.map((name, i) => {
    const item = document.createElement('button')
    const [description, d] = cues[name]
    item.type = 'button'
    item.style.cssText =
      common +
      'background:#173349;text-align:left;display:flex;flex-direction:column;gap:3px;justify-content:center;min-height:clamp(54px,22vh,92px);padding:5px 9px;'
    item.setAttribute('aria-label', name)
    const icon = document.createElement('canvas')
    icon.width = icon.height = 50
    icon.style.cssText = 'width:25px;height:25px;pointer-events:none;background:none'
    const pen = icon.getContext('2d')!
    pen.scale(2, 2)
    pen.lineWidth = 2
    pen.lineCap = 'round'
    pen.strokeStyle = i % 2 ? '#ffc46e' : '#79f2cf'
    pen.stroke(new Path2D(d))
    const detail = document.createElement('small')
    detail.style.cssText = 'font:500 11px system-ui;color:#bad1dd'
    detail.textContent = description
    item.append(name, detail)
    item.onclick = () => {
      expand(false)
      change(name)
    }
    item.onpointerenter = () => {
      item.style.background = '#215470'
    }
    item.onpointerleave = () => {
      item.style.background = '#173349'
    }
    grid.append(item)
    return { item, icon, detail }
  })
  function expand(open: boolean) {
    shade.hidden = !open
    picker.setAttribute('aria-expanded', String(open))
    if (open) {
      const small = innerWidth < 455 || innerHeight < 340
      for (const { icon, detail, item } of options) {
        item.prepend(icon)
        icon.style.display = small && innerHeight < 300 ? 'none' : ''
        detail.hidden = small
      }
      options[0].item.focus({ preventScroll: true })
    } else {
      for (const { icon } of options) icon.remove()
      picker.focus({ preventScroll: true })
    }
  }
  picker.onclick = () => expand(!!shade.hidden)
  shade.onkeydown = (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation()
      expand(false)
    }
    if (e.key === 'Tab') {
      const last = options[options.length - 1].item
      if (e.shiftKey && document.activeElement === close) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        close.focus()
      }
    }
  }
  shade.onclick = (e) => {
    if (e.target === shade) expand(false)
  }
  close.onclick = () => expand(false)
  shade.hidden = true
  title.append(close)
  card.append(title, grid)
  shade.append(card)
  overlay.append(picker, shade)
  return {
    get open() {
      return !shade.hidden
    },
    close() {
      if (!shade.hidden) expand(false)
    },
    update(active: Line, grinding: boolean) {
      const narrow = innerWidth < 530
      picker.hidden = !!overlay.querySelector('#touch[inert]') || (narrow && grinding)
      picker.style.top = narrow ? 'max(76px,min(31vh,99px))' : 'max(12px,env(safe-area-inset-top))'
      for (const { item } of options) {
        const selected = item.getAttribute('aria-label') === active
        if (item.getAttribute('aria-pressed') === String(selected)) continue
        item.setAttribute('aria-pressed', String(selected))
        item.style.borderColor = selected ? '#7ff2d6' : '#ffffff26'
      }
    },
  }
}
