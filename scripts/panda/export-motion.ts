/** Offline bridge for a reviewed checkout. The browser and CLI never run Blender. */
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import RAPIER from '@dimforge/rapier3d-compat'
import { BackSide, Mesh, MeshBasicMaterial, type Object3D } from 'three'
import { createSkateboard } from '../../modules/vehicles/skateboard/index'
import { createOllieReplay } from '../../modules/vehicles/skateboard/demo/replay'
import { createRider } from '../../modules/vehicles/skateboard/rider'

const folder = fileURLToPath(new URL('../../.dream-loop/studio/', import.meta.url))
const fps = 30

function meshData(node: Mesh) {
  const { geometry, material } = node
  if (Array.isArray(material) || !geometry.index) throw Error('Expected indexed, single-material parts')
  const { position, normal, color } = geometry.attributes
  if (!color && !(material instanceof MeshBasicMaterial)) throw Error('Expected per-vertex color')
  return {
    position: Array.from(position.array),
    normal: Array.from(normal.array),
    color: material instanceof MeshBasicMaterial ? material.color.toArray() : Array.from(color.array),
    outline: material.side === BackSide,
    indices: Array.from(geometry.index.array),
  }
}

async function sample() {
  await RAPIER.init()
  const world = new RAPIER.World({ x: 0, y: -14, z: 0 })
  world.createCollider(RAPIER.ColliderDesc.cuboid(50, 1, 50).setTranslation(0, -1, 0))
  world.step()
  const board = createSkateboard(world)
  const rider = createRider('stylized')
  try {
    const nodes: Object3D[] = []
    rider.root.traverse((node) => nodes.push(node))
    const parts = nodes.map((node) => ({
      parent: nodes.indexOf(node.parent!),
      name: node.name,
      mesh: node instanceof Mesh ? meshData(node) : undefined,
    }))
    const frames = []
    const replay = createOllieReplay(board)
    replay.start()
    for (let i = 0; i < fps * 10; i++) {
      if (i > 0) replay.advance(1 / fps)
      rider.pose(board.state)
      rider.root.updateMatrixWorld(true)
      frames.push({
        phase: board.state.motion.phase,
        path: board.state.position.toArray(),
        world: nodes.map((part) => part.matrixWorld.toArray()),
      })
      if (replay.status === 'done') break
    }
    const phases = new Set<string>(frames.map((f) => f.phase))
    for (const key of ['ride', 'push', 'load', 'pop', 'float', 'descend', 'land']) {
      if (!phases.has(key)) throw Error('Missing motion cue ' + key)
    }
    if (replay.status !== 'done') throw Error('Incomplete ollie preview')
    console.log(frames.length, 'frames at', fps, 'fps,', parts.length, 'nodes')
    return { fps, parts, frames }
  } finally {
    rider.dispose()
    board.dispose()
    world.free()
  }
}

const capture = await sample()
mkdirSync(folder, { recursive: true })
writeFileSync(folder + 'motion.json', JSON.stringify(capture))
