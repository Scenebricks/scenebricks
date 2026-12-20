/** Check the exported skin in a second runtime, including the actual deformed surface. */
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { AnimationMixer, LoopOnce, Matrix4, Mesh, SkinnedMesh, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { Motion } from './export-motion'

const spill = process.argv.includes('--fall')
const folder = new URL(
  spill ? '../../.dream-loop/active-ragdoll/' : '../../.dream-loop/rig/',
  import.meta.url,
)
const capture: Motion = JSON.parse(readFileSync(new URL('motion.json', folder), 'utf8'))
const file = readFileSync(
  new URL(spill ? 'Open-Mechanics-Panda-Fall.glb' : 'Open-Mechanics-Panda-Rig.glb', folder),
)
const { scene, animations } = await new GLTFLoader().parseAsync(Uint8Array.from(file).buffer, '')
assert.equal(animations.length, 1)
const [clip] = animations
assert(Math.abs(clip.duration - (capture.frames.length - 1) / capture.fps) < 1e-5)
const mixer = new AnimationMixer(scene)
const action = mixer.clipAction(clip)
action.setLoop(LoopOnce, 1)
action.clampWhenFinished = true
action.play()

// Blender can split vertices and reorder both joints and weights. Match by
// bind position and influences, independently of the exported buffer order.
function correspondence(node: Mesh, part: Motion['parts'][number]) {
  const { position, skin } = part
  const { attributes: a } = node.geometry
  const lookup = new Map<string, number[]>()
  for (let i = 0; i < position.length; i += 3) {
    const key = position.slice(i, i + 3).join(',')
    const rows = lookup.get(key) ?? []
    rows.push(i / 3)
    lookup.set(key, rows)
  }
  const joints =
    node instanceof SkinnedMesh
      ? node.skeleton.bones.map((bone) => capture.bones.findIndex((b) => b.name === bone.userData.name))
      : []
  if (skin) {
    assert(node instanceof SkinnedMesh)
    assert.equal(joints.length, capture.bones.length)
    assert.deepEqual(
      [...joints].sort((a, b) => a - b),
      capture.bones.map((_, i) => i),
    )
  }
  const vertex = new Vector3()
  const matches = Array.from({ length: a.position.count }, (_, i) => {
    const key = vertex.fromBufferAttribute(a.position, i).toArray().join(',')
    const candidates = lookup.get(key)
    assert(candidates, 'Unknown bind position on ' + node.name + ', vertex ' + i)
    if (!skin) return candidates[0]
    const weights = new Map<number, number>()
    for (let k = 0; k < 4; k++) {
      const weight = a.skinWeight.getComponent(i, k)
      if (weight > 0) weights.set(joints[a.skinIndex.getComponent(i, k)], weight)
    }
    const match = candidates.find((id) => {
      // Blender's glTF exporter prunes weights up to 0.0001 and
      // normalizes the rest. The motion check still uses the uncut values.
      const expected = new Map<number, number>()
      let total = 0
      for (let j = 4 * id; j < 4 * id + 4; j++) {
        if (skin.weights[j] <= 1e-4) continue
        expected.set(skin.joints[j], skin.weights[j])
        total += skin.weights[j]
      }
      for (const [joint, weight] of expected)
        if (Math.abs((weights.get(joint) ?? -1) - weight / total) > 2e-5) return false
      return weights.size === expected.size
    })
    assert(match !== undefined, 'Changed skin weights on ' + node.name + ', vertex ' + i)
    return match
  })
  return matches
}

const meshes: Mesh[] = []
scene.traverse((node) => {
  if (node instanceof Mesh) meshes.push(node)
})
assert.equal(meshes.length, capture.parts.length)
const checks = meshes.map((node) => {
  const id = parseInt(node.name, 10)
  const part = capture.parts[id]
  assert(part)
  assert.equal(node.geometry.index!.count, part.indices.length)
  assert(node.geometry.getAttribute('normal'))
  if (!part.outline) assert(node.geometry.getAttribute('color'))
  assert.equal(node instanceof SkinnedMesh, !!part.skin)
  return { id, node, part, vertices: correspondence(node, part) }
})
assert(checks.some((c) => c.part.skin))
assert.equal(new Set(checks.map((c) => c.id)).size, capture.parts.length)
const inverse = capture.bones.map((b) => new Matrix4().fromArray(b.inverse))
const origin = new Vector3().fromArray(capture.frames[0].path)
const expected = new Vector3(),
  actual = new Vector3(),
  source = new Vector3()
let maximum = 0,
  count = 0
for (const [i, sample] of capture.frames.entries()) {
  mixer.setTime(i / capture.fps)
  scene.updateMatrixWorld(true)
  const joints = sample.joints.map((m, j) => new Matrix4().fromArray(m).multiply(inverse[j]))
  for (const { node, id, part, vertices } of checks) {
    const { skin, position } = part
    const rigid = new Matrix4().fromArray(sample.world[id])
    // A stationary skin origin causes late-frame culling in viewers that
    // compute the bounding sphere once. Require travel on a mesh ancestor.
    if (skin)
      assert(
        source
          .setFromMatrixPosition(node.matrixWorld)
          .add(origin)
          .distanceTo(expected.fromArray(sample.path)) < 0.0001,
        'Skin origin must follow the rider',
      )
    for (let k = 0; k < vertices.length; k++) {
      const v = vertices[k]
      if (skin) {
        expected.set(0, 0, 0)
        for (let j = 4 * v; j < 4 * v + 4; j++) {
          if (!skin.weights[j]) continue
          source.fromArray(position, 3 * v).applyMatrix4(joints[skin.joints[j]])
          expected.addScaledVector(source, skin.weights[j])
        }
      } else expected.fromArray(position, 3 * v).applyMatrix4(rigid)
      expected.sub(origin)
      node.getVertexPosition(k, actual).applyMatrix4(node.matrixWorld)
      const error = expected.distanceTo(actual)
      if (!(error < 0.0001))
        throw Error(
          'Frame ' + (i + 1) + ', ' + node.name + ', vertex ' + k + ', deviation ' + error + ' m',
        )
      maximum = Math.max(maximum, error)
      count++
    }
  }
}
console.log(
  capture.frames.length,
  'samples,',
  capture.bones.length,
  'bones,',
  count,
  'vertex comparisons, max deviation',
  maximum,
  'm',
)
