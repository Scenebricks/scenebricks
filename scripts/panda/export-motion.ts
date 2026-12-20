/** Offline bridge for a reviewed checkout. The browser and CLI never run Blender. */
import { mkdirSync, writeFileSync } from 'node:fs'
import RAPIER from '@dimforge/rapier3d-compat'
import {
  BackSide,
  Bone,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Scene,
  InstancedMesh,
  type Skeleton,
  SkinnedMesh,
} from 'three'
import { createSkateboard } from '../../modules/vehicles/skateboard/index'
import { createOllieReplay } from '../../modules/vehicles/skateboard/demo/replay'
import { createRider } from '../../modules/vehicles/skateboard/rider'
import { createActiveRagdoll } from '../../modules/physics/active-ragdoll/index'
import { createFallReplay } from '../../modules/physics/active-ragdoll/demo/replay'
import { createRailGrind } from '../../modules/vehicles/rail-grind'
import { bar, takeoff, createGrindReplay } from '../../modules/vehicles/rail-grind/demo/replay'
import { addTrack } from '../../modules/vehicles/rail-grind/demo/track'
import { disposeScene } from '../../apps/playground/art'
import { folder, spill, grinding } from './take'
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
  const fall = spill || grinding ? createActiveRagdoll(world, board, rider) : undefined
  const grind =
    grinding && fall ? createRailGrind(board, fall, rider, [bar], { trick: '50-50' }) : undefined
  const scenery = new Scene()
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
    if (grind) {
      addTrack(scenery, bar, takeoff)
      scenery.updateMatrixWorld(true)
      for (const object of scenery.children) {
        if (!(object instanceof Mesh) || object instanceof InstancedMesh) continue
        const geometry = object.geometry
        if (!geometry.index)
          geometry.setIndex(Array.from({ length: geometry.attributes.position.count }, (_, i) => i))
        meshes.push(object)
      }
    }
    const parts = meshes.map((node) => ({
      ...meshData(node),
      fixed: node.parent === scenery || undefined,
    }))
    const frames = []
    const replay = grind
      ? createGrindReplay(grind, board)
      : fall
        ? createFallReplay(fall)
        : createOllieReplay(board)
    replay.start()
    for (let i = 0; i < fps * 10; i++) {
      if (i > 0) replay.advance(1 / fps)
      if (!fall) rider.pose(board.state)
      rider.root.updateMatrixWorld(true)
      frames.push({
        phase: grind
          ? grind.state.phase === 'grind'
            ? 'grind'
            : board.state.motion.phase
          : (fall?.state.phase ?? board.state.motion.phase),
        path: rider.root.position.toArray(),
        joints: skeleton.bones.map((bone) => bone.matrixWorld.toArray()),
        world: meshes.map((part) => part.matrixWorld.toArray()),
      })
      if (replay.status === 'done') break
    }
    const phases = new Set<string>(frames.map((f) => f.phase))
    const required = grind
      ? ['ride', 'push', 'load', 'pop', 'grind', 'land']
      : fall
        ? ['ride', 'brace', 'fall', 'down', 'rise']
        : ['ride', 'push', 'load', 'pop', 'float', 'descend', 'land']
    for (const key of required) {
      if (!phases.has(key)) throw Error('Missing motion cue ' + key)
    }
    if (
      replay.status !== 'done' ||
      (spill && !fall?.state.handContact) ||
      (grind && grind.state.exit !== 'end')
    )
      throw Error('Incomplete rider preview')
    console.log(frames.length, 'frames at', fps, 'fps,', parts.length, 'meshes,', bones.length, 'bones')
    return { fps, bones, parts, frames }
  } finally {
    disposeScene(scenery)
    grind?.dispose()
    fall?.dispose()
    rider.dispose()
    board.dispose()
    world.free()
  }
}

export type Motion = Awaited<ReturnType<typeof sample>>
const capture = await sample()
mkdirSync(folder, { recursive: true })
writeFileSync(new URL('motion.json', folder), JSON.stringify(capture))
