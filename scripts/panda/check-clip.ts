/** Verify Blender's portable clip in Three.js against every sampled world transform. */
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { AnimationMixer, LoopOnce, Mesh, type Object3D } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const folder = new URL('../../.dream-loop/studio/', import.meta.url)
const capture: {
  fps: number
  frames: { path: number[]; world: number[][] }[]
  parts: { mesh?: { outline: boolean; indices: number[] } }[]
} = JSON.parse(readFileSync(new URL('motion.json', folder), 'utf8'))
const file = readFileSync(new URL('Open-Mechanics-Panda.glb', folder))
const { scene, animations } = await new GLTFLoader().parseAsync(Uint8Array.from(file).buffer, '')
assert.equal(animations.length, 1)
const [clip] = animations
assert(Math.abs(clip.duration - (capture.frames.length - 1) / capture.fps) < 1e-5)
const mixer = new AnimationMixer(scene)
const action = mixer.clipAction(clip)
action.setLoop(LoopOnce, 1)
action.clampWhenFinished = true
action.play()

const nodes = new Map<number, Object3D>()
scene.traverse((node) => {
  if (node === scene) return
  const id = parseInt(node.name, 10)
  assert(!nodes.has(id) && capture.parts[id], 'Unexpected node ' + node.name)
  nodes.set(id, node)
  const source = capture.parts[id].mesh
  if (source) {
    assert(node instanceof Mesh)
    assert(node.geometry.index && node.geometry.getAttribute('normal'))
    assert.equal(node.geometry.index.count, source.indices.length)
    if (!source.outline) assert(node.geometry.getAttribute('color'))
  }
})
assert.equal(nodes.size, capture.parts.length)

let maximum = 0
const origin = capture.frames[0].path
for (const [i, sample] of capture.frames.entries()) {
  mixer.setTime(i / capture.fps)
  scene.updateMatrixWorld(true)
  for (const [id, node] of nodes) {
    const matrix = node.matrixWorld.elements
    sample.world[id].forEach((value, k) => {
      const expected = k >= 12 && k <= 14 ? value - origin[k - 12] : value
      const error = Math.abs(expected - matrix[k])
      assert(error < 1e-4, `Frame ${i + 1}, ${node.name}, element ${k}, error ${error}`)
      maximum = Math.max(maximum, error)
    })
  }
}
console.log(capture.frames.length, 'samples,', nodes.size, 'nodes, max matrix error', maximum)
