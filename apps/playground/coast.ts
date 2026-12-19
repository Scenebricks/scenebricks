import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { Context, Demo, Values } from './types'
import { scenery, disposeScene, seeded, sky } from './art'
import type { WebGPURenderer } from 'three/webgpu'
interface Surface {
  mesh: T.Mesh
  configure(patch: Values): void
  update(t: number): void
  dispose(): void
}
export function coast(
  ctx: Context,
  id: string,
  renderer: T.WebGLRenderer | WebGPURenderer,
  surface: Surface,
  reflect?: (s: T.Scene, c: T.PerspectiveCamera) => void,
): Demo {
  const { canvas, capture, frame } = ctx
  const simple = !reflect
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(simple ? 47 : 51, 1, 0.07, 250)
  scene.background = new T.Color(simple ? '#91dcfe' : '#eca58e')
  scene.fog = new T.FogExp2(simple ? '#c9effd' : '#eeac99', simple ? 0.025 : 0.018)
  const rand = seeded(58)
  const { bake, box, cone, rock, add } = scenery(scene)
  if (!simple) sky(scene, '#345599', '#f6b18b', new T.Vector3(-0.28, 0.21, -1))
  scene.add(new T.HemisphereLight(simple ? 0xfffaff : 0xffdfb2, 0x83baff, 1.76))
  const key = new T.DirectionalLight(simple ? 0xffe4ac : 0xffbd7c, 2.7)
  key.position.set(simple ? 12 : -14, 16, -8)
  scene.add(key)
  const basalt = simple ? '#445877' : '#1b2235'
  for (let i = 0; i < 60; i++) {
    const a = rand() * Math.PI * 2
    const d = 33 + rand() * 45
    const x = Math.sin(a) * d,
      z = Math.cos(a) * d
    rock(basalt, x, -1, z, rand() * 11 + 4, (simple ? 5 : 2) + rand() * (simple ? 9 : 5), 10, a, 0.22)
    if (simple) rock('#ffffff', x, 12 + rand() * 5, z, 12, 2.3, 5, a)
  }
  if (simple) {
    rock('#d3a377', 0, -0.77, 0, 3.4, 1.62, 3.4)
    rock('#94b441', 0, -0.26, 0, 2.63, 1.54, 2.63)
    for (let i = 0; i < 12; i++) {
      const a = rand() * 6.28,
        x = Math.sin(a) * 1.93,
        z = Math.cos(a) * 1.93
      if (x < 0.62 && z > -0.8) continue
      const h = 1 + rand() * 1.6
      cone('#157565', x, h * 0.57 + 0.51, z, 0.65, h)
      cone('#50aa6a', x, h * 0.87 + 0.44, z, 0.53, h * 0.78)
    }
    for (let i = 0; i < 6; i++)
      add(
        new T.CylinderGeometry(0.47 - 0.042 * i, 0.512 - 0.042 * i, 1, 12),
        i % 2 ? '#fff6e1' : '#ff4522',
        -0.55,
        1 + i * 0.471,
        0.13,
        1,
        0.48,
        1,
      )
    add(new T.CylinderGeometry(0.49, 0.49, 1, 12), '#233957', -0.55, 3.655, 0.13, 1, 0.13, 1)
    add(new T.CylinderGeometry(0.27, 0.27, 1, 12), '#ffbe45', -0.55, 3.92, 0.13, 1, 0.43, 1)
    cone('#cf3422', -0.55, 4.28, 0.13, 0.5, 0.44)
    box('#233957', -0.55, 4.54, 0.13, 0.052, 0.42, 0.052)
    for (let i = 0; i < 16; i++) box('#c38042', -1.2, 0.44, 2 + i * 0.22, 1.17, 0.12, 0.21)
    for (const z of [2, 3.57, 5.19])
      for (const x of [-1.69, -0.72]) box('#7c4931', x, 0.1, z, 0.145, 1.31, 0.145)
    for (let i = 0; i < 12; i++)
      rock(
        i % 2 ? '#717880' : '#4f6472',
        rand() * 1.94 + 1,
        0.04,
        rand() * 2,
        rand() * 0.67,
        rand() * 0.72,
        0.64,
        rand(),
      )
  } else {
    rock('#2a4660', 0, -5, 0, 88, 1, 88)
    for (const side of [-1, 1]) {
      for (let i = 0; i < 20; i++) {
        const x = side * (7 + rand() * 9),
          z = rand() * 33 - 21
        rock(
          basalt,
          x,
          -0.69,
          z,
          rand() * 3.2,
          0.9 + rand() * 3,
          1 + rand() * 2.67,
          rand(),
          rand() * 0.23,
        )
      }
    }
    for (let i = 0; i < 9; i++) {
      const x = 4 + rand() * 5,
        z = -6 + rand() * 3
      rock(basalt, x, 0.01, z, 1.93, 0.94, 1.44)
      cone('#141d28', x, 1.67, z, 0.74, 1.5 + rand() * 3)
    }
  }
  bake()
  scene.add(surface.mesh)
  const controls = new OrbitControls(camera, canvas)
  controls.enablePan = false
  controls.minDistance = 3
  controls.maxDistance = 23
  controls.maxPolarAngle = Math.PI * 0.478
  controls.enableDamping = true
  function reset() {
    camera.position.set(...((simple ? [7, 6.7, 10.5] : [0, 1.65, 5.4]) as [number, number, number]))
    controls.target.set(0, simple ? 0.84 : 0.58, 0)
    controls.update()
  }
  reset()
  function resize() {
    camera.aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight)
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(capture ? 1 : Math.min(devicePixelRatio, 1.5))
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false)
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  resize()
  let raf = 0,
    time = capture ? 2 : 0,
    last = performance.now()
  function render(now: number) {
    time += capture ? 0 : Math.max(0, Math.min(0.1, (now - last) / 1000))
    last = now
    controls.update()
    surface.update(time)
    reflect?.(scene, camera)
    renderer.render(scene, camera)
    frame()
    if (!capture) raf = requestAnimationFrame(render)
  }
  raf = requestAnimationFrame(render)
  return {
    configure(c) {
      surface.configure(c[id])
    },
    stats() {
      return {
        backend: 'backend' in renderer && 'isWebGPUBackend' in renderer.backend ? 'WebGPU' : 'WebGL2',
        time: +time.toFixed(1),
      }
    },
    reset() {
      reset()
      surface.update(0)
      time = 0
    },
    debug(v) {
      ;(surface.mesh.material as T.MeshBasicMaterial).wireframe = v
    },
    dispose() {
      cancelAnimationFrame(raf)
      observer.disconnect()
      controls.dispose()
      surface.dispose()
      disposeScene(scene)
      renderer.dispose()
    },
  }
}
