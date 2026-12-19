import {
  Mesh,
  MeshNormalMaterial,
  PerspectiveCamera,
  Scene,
  TorusKnotGeometry,
  WebGLRenderer,
} from 'three'
import type { Mount } from '../../../apps/playground/types'
import { advance } from './index'

const mount: Mount = ({ canvas, config, frame }) => {
  const renderer = new WebGLRenderer({ canvas, antialias: true })
  renderer.setClearColor(0x101720)
  const scene = new Scene()
  const mesh = new Mesh(new TorusKnotGeometry(1, 0.28, 128), new MeshNormalMaterial())
  scene.add(mesh)
  const camera = new PerspectiveCamera(55, 1, 0.1, 100)
  camera.position.z = 5
  const observer = new ResizeObserver(() => {
    const w = Math.max(canvas.clientWidth, 1)
    const h = Math.max(canvas.clientHeight, 1)
    camera.aspect = w / h
    camera.position.z = 5 / Math.min(1, camera.aspect)
    camera.updateProjectionMatrix()
    renderer.setSize(w, h, false)
  })
  observer.observe(canvas)

  let speed = Number(config['sample-spin']?.speed ?? 1)
  let paused = false
  const toggle = () => {
    paused = !paused
  }
  const key = (event: KeyboardEvent) => {
    if (event.code === 'Space' && !event.repeat) {
      event.preventDefault()
      toggle()
    }
  }
  canvas.addEventListener('click', toggle)
  window.addEventListener('keydown', key)
  let previous = performance.now()
  renderer.setAnimationLoop((now) => {
    const seconds = Math.max(0, Math.min((now - previous) / 1000, 0.1))
    previous = now
    if (!paused) advance(mesh, seconds, speed)
    renderer.render(scene, camera)
    frame()
  })

  return {
    stats() {
      return { angle: mesh.rotation.y, speed, paused }
    },
    configure(next) {
      speed = Number(next['sample-spin']?.speed ?? 1)
    },
    reset() {
      mesh.rotation.y = 0
      paused = false
    },
    dispose() {
      renderer.setAnimationLoop(null)
      observer.disconnect()
      canvas.removeEventListener('click', toggle)
      window.removeEventListener('keydown', key)
      mesh.geometry.dispose()
      mesh.material.dispose()
      renderer.dispose()
    },
  }
}
export default mount
