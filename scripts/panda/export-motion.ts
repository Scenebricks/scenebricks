/** Offline bridge for a reviewed checkout. The browser and CLI never run Blender. */
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import RAPIER from '@dimforge/rapier3d-compat'
import { BackSide, Bone, Matrix4, Mesh, MeshBasicMaterial, type Skeleton, SkinnedMesh } from 'three'
import { createSkateboard } from '../../modules/vehicles/skateboard/index'
import { createOllieReplay } from '../../modules/vehicles/skateboard/demo/replay'
import { createRider } from '../../modules/vehicles/skateboard/rider'
import { createActiveRagdoll } from '../../modules/physics/active-ragdoll/index'
import { createFallReplay } from '../../modules/physics/active-ragdoll/demo/replay'

const spill = process.argv.includes('--fall')
const folder = fileURLToPath(
  new URL(spill ? '../../.dream-loop/active-ragdoll/' : '../../.dream-loop/rig/', import.meta.url),
)
const fps = 30

function meshData(node: Mesh) {
  const { geometry, material } = node
  if (Array.isArray(material) || !geometry.index) throw Error('Expected indexed, single-material parts')
  const { position, normal, color, skinIndex, skinWeight } = geometry.attributes
  if (!color && !(material instanceof MeshBasicMaterial)) throw Error('Expected per-vertex color')
  if (node instanceof SkinnedMesh && !node.bindMatrix.equals(new Matrix4()))
    throw Error('Expected armature-space bind vertices')
  return {
    position: Array.from(position.array),
    normal: Array.from(normal.array),
    color: material instanceof MeshBasicMaterial ? material.color.toArray() : Array.from(color.array),
    outline: material.side === BackSide,
    indices: Array.from(geometry.index.array),
    skin:
      node instanceof SkinnedMesh
        ? { joints: Array.from(skinIndex.array), weights: Array.from(skinWeight.array) }
        : undefined,
  }
}

async function sample() {
  await RAPIER.init()
  const world = new RAPIER.World({ x: 0, y: -14, z: 0 })
  world.createCollider(RAPIER.ColliderDesc.cuboid(50, 1, 50).setTranslation(0, -1, 0))
  world.step()
  const board = createSkateboard(world)
  const rider = createRider('stylized')
  const fall = spill ? createActiveRagdoll(world, board, rider) : undefined
  try {
    const skeleton: Skeleton | undefined = rider.skeleton
    if (!skeleton) throw Error('Expected a rigged rider')
    const meshes: Mesh[] = []
    rider.root.traverse((node) => {
      if (node instanceof Mesh) meshes.push(node)
      if (node instanceof SkinnedMesh && node.skeleton !== skeleton)
        throw Error('Expected one shared skeleton')
    })
    const bones = skeleton.bones.map((bone, index) => ({
      name: bone.name,
      parent: bone.parent instanceof Bone ? skeleton.bones.indexOf(bone.parent) : -1,
      inverse: skeleton.boneInverses[index].toArray(),
    }))
    const parts = meshes.map(meshData)
    const frames = []
    const replay = fall ? createFallReplay(fall) : createOllieReplay(board)
    replay.start()
    for (let i = 0; i < fps * 10; i++) {
      if (i > 0) replay.advance(1 / fps)
      if (!fall) rider.pose(board.state)
      rider.root.updateMatrixWorld(true)
      frames.push({
        phase: fall?.state.phase ?? board.state.motion.phase,
        path: rider.root.position.toArray(),
        joints: skeleton.bones.map((bone) => bone.matrixWorld.toArray()),
        world: meshes.map((part) => part.matrixWorld.toArray()),
      })
      if (replay.status === 'done') break
    }
    const phases = new Set<string>(frames.map((f) => f.phase))
    const required = fall
      ? ['ride', 'brace', 'fall', 'down', 'rise']
      : ['ride', 'push', 'load', 'pop', 'float', 'descend', 'land']
    for (const key of required) {
      if (!phases.has(key)) throw Error('Missing motion cue ' + key)
    }
    if (replay.status !== 'done' || (fall && !fall.state.handContact))
      throw Error('Incomplete rider preview')
    console.log(frames.length, 'frames at', fps, 'fps,', parts.length, 'meshes,', bones.length, 'bones')
    return { fps, bones, parts, frames }
  } finally {
    fall?.dispose()
    rider.dispose()
    board.dispose()
    world.free()
  }
}

export type Motion = Awaited<ReturnType<typeof sample>>
const capture = await sample()
mkdirSync(folder, { recursive: true })
writeFileSync(folder + 'motion.json', JSON.stringify(capture))
