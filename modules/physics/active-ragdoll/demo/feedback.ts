import * as T from 'three'
import type { createInput } from '../../../../packages/core/input'

/** A short fan of ink strokes anchored at the first paw collision, in simulation time. */
export function impact(scene: T.Scene) {
  const triangles: number[] = []
  for (let i = 0; i < 12; i++) {
    const angle = (i * Math.PI) / 6
    const x = Math.cos(angle),
      y = Math.sin(angle)
    const reach = i % 2 ? 0.34 : 0.49
    triangles.push(
      x * 0.15,
      y * 0.15,
      0,
      x * 0.2 + y * 0.052,
      y * 0.2 - x * 0.052,
      0,
      x * reach,
      y * reach,
      0,
    )
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(triangles, 3))
  const material = new T.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false })
  const gold = new T.Color('#ffb230')
  const burst = new T.Mesh(geometry, material)
  scene.add(burst)
  let start = -1
  return (camera: T.Camera, contact: boolean, point: T.Vector3, time: number) => {
    if (!contact) start = -1
    else if (start < 0) {
      start = time
      burst.position.copy(point)
    }
    const t = (time - start) / 0.19
    burst.visible = contact && t >= 0 && t < 1
    if (burst.visible) {
      burst.quaternion.copy(camera.quaternion)
      const scale = 0.65 + Math.sqrt(t) * 0.85
      burst.scale.set(scale, scale * 0.57, 1)
      material.color.set('#fffdea').lerp(gold, t)
      material.opacity = 1 - t
    }
  }
}

export function controls(
  overlay: HTMLElement,
  canvas: HTMLCanvasElement,
  input: ReturnType<typeof createInput>,
  coarse: MediaQueryList,
) {
  const button = document.createElement('button')
  button.type = 'button'
  button.setAttribute('aria-label', 'Fall')
  button.setAttribute('aria-keyshortcuts', 'Space')
  button.style.cssText = `
    position:absolute;right:16px;bottom:16px;min-height:44px;border-radius:24px;
    background:#0b242ee8;color:#fff;border:1px solid #ffffff96;padding:8px 11px 8px 16px;
    font:700 14px system-ui;box-shadow:0 2px 6px #08141e33;`
  const key = document.createElement('kbd')
  key.textContent = 'Space'
  key.style.cssText = `
    background:#9bf6e2;color:#083935;font:600 12px system-ui;border-radius:6px;
    padding:4px 7px;margin-left:10px;`
  button.append('Fall', key)
  const unbind = input.bindButton(button, 'jump')
  button.onpointerdown = () => canvas.focus({ preventScroll: true })
  button.onclick = (event) => {
    if (event.detail !== 0) return // Keyboard or assistive technology.
    input.press('jump', true)
    input.press('jump', false)
  }
  const resize = () => {
    button.hidden = coarse.matches
  }
  resize()
  coarse.addEventListener('change', resize)
  const status = document.createElement('span')
  status.style.cssText = `
    position:absolute;left:max(12px,env(safe-area-inset-left));top:12px;
    color:#fff;background:#0b202edb;padding:6px 10px;border-radius:7px;
    font:600 12px system-ui;pointer-events:none;user-select:none;`
  overlay.append(button, status)
  const labels = { ride: 'Approach', brace: 'Brace', fall: 'Falling', down: 'Down', rise: 'Get up' }
  return {
    update(phase: keyof typeof labels, preview: boolean) {
      status.hidden = phase === 'ride' && !preview
      status.textContent = (preview ? '0.65×  ·  ' : '') + labels[phase]
    },
    dispose() {
      coarse.removeEventListener('change', resize)
      unbind()
    },
  }
}
