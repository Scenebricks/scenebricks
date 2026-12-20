import { beforeAll, expect, it } from 'vitest'
import RAPIER from '@dimforge/rapier3d-compat'
import { Mesh, MeshToonMaterial, Scene, SkinnedMesh, Vector3 } from 'three'
import { createRider } from './rider'
import { createSkateboard } from './index'
import { portraitMeshes } from './portraitMeshes'

beforeAll(async () => {
  await RAPIER.init()
})

it('keeps the baked Blender surfaces closed and outward-facing after quantization', () => {
  for (const { xyz, faces } of portraitMeshes) {
    expect(xyz.length % 3).toBe(0)
    const vertices = Array.from({ length: xyz.length / 3 }, (_, i) =>
      new Vector3().fromArray(xyz, i * 3),
    )
    const edges = new Set<string>()
    let volume = 0
    const normal = new Vector3()
    const triangles = Object.values(faces).flat()
    expect(triangles.length % 3).toBe(0)
    for (let i = 0; i < triangles.length; i += 3) {
      const [a, b, c] = triangles.slice(i, i + 3)
      const A = vertices[a],
        B = vertices[b],
        C = vertices[c]
      normal.subVectors(B, A).cross(C.clone().sub(A))
      if (!normal.lengthSq()) throw Error('Collapsed triangle at index ' + i)
      volume += A.dot(normal)
      for (const [u, v] of [
        [a, b],
        [b, c],
        [c, a],
      ]) {
        const edge = u + '/' + v
        if (edges.has(edge)) throw Error('Repeated directed edge ' + edge)
        edges.add(edge)
      }
    }
    expect(volume).toBeGreaterThan(0)
    for (const edge of edges) {
      const [u, v] = edge.split('/')
      if (!edges.has(v + '/' + u)) throw Error('Boundary at ' + edge)
    }
  }
})

it('squints on a hard landing and restores open eyes on reset without carrying pose history', () => {
  const world = new RAPIER.World({ x: 0, y: -14, z: 0 })
  world.createCollider(RAPIER.ColliderDesc.cuboid(10, 1, 10).setTranslation(0, -1, 0))
  world.step()
  const board = createSkateboard(world)
  const panda = createRider('stylized')
  try {
    const eyes = panda.skeleton!.getBoneByName('eyes')!
    let smallest = 1
    for (let i = 0; i < 180; i++) {
      const state = board.advance(1 / 120, { ollie: i < 60 })
      panda.pose(state)
      if (!state.grounded) expect(eyes.scale.y).toBe(1)
      smallest = Math.min(eyes.scale.y, smallest)
    }
    expect(smallest).toBeLessThan(0.25)
    board.reset()
    panda.pose(board.state)
    expect(eyes.scale.y).toBe(1)
  } finally {
    panda.dispose()
    board.dispose()
    world.free()
  }
})

it('plants a kick, the middle or a single truck on the rail and keeps both boots within reach', () => {
  const world = new RAPIER.World({ x: 0, y: -14, z: 0 })
  const board = createSkateboard(world)
  const rider = createRider('stylized')
  const deck = rider.root.getObjectByName('Board')!
  const hips = rider.root.getObjectByName('Hips')!
  const { state } = board
  const { motion, position, normal } = state
  state.heading = Math.PI / 2
  normal.set(0.13, 1, 0).normalize()
  position.set(-3, 2, 1)
  const crown = position.clone().addScaledVector(normal, 0.0335)
  const foot = (id: string) =>
    deck.worldToLocal(rider.skeleton!.getBoneByName(id)!.getWorldPosition(new Vector3()))
  try {
    for (const sign of [-1, 1]) {
      for (const side of [-1, 1]) {
        for (const [z, y, turn, pitch] of [
          [0.4 * sign, 0.1, side, 0.206 * sign],
          [0.248 * sign, 0.0335, 0, 0.2 * sign],
          [0, 0.075, side, 0],
        ]) {
          motion.railPivot = z
          for (const load of [0, 0.3, 0.7, 1]) {
            motion.railWeight = load
            motion.noseSlide = turn * load
            motion.nose = pitch * load
            motion.spread = 1.1
            for (const bend of [0, 0.46, 1]) {
              state.lean = turn ? 0 : side * 0.94
              motion.bend = bend
              rider.pose(state)
              for (const id of ['shin_front', 'foot_front', 'shin_rear', 'foot_rear'])
                expect(rider.skeleton!.getBoneByName(id)!.position.length()).toBeCloseTo(0.416, 7)
              if (!load) expect(rider.root.position.equals(position)).toBe(true)
              if (load !== 1) continue
              const contact = deck.localToWorld(new Vector3(0, y, z))
              expect(contact.distanceTo(crown)).toBeLessThan(1e-7)
              const front = foot('foot_front')
              const rear = foot('foot_rear')
              if (z === 0) {
                expect(hips.position.z).toBeCloseTo(0)
                expect(rear.z - front.z).toBeGreaterThan(0.52)
              } else {
                // The loaded boot stays directly over the support. The
                // opposite end is lifted, including on a sloping rail.
                expect(hips.position.z * sign).toBeGreaterThan(0.17)
                const loaded = sign > 0 ? rear : front
                expect(Math.abs(loaded.z - z)).toBeLessThan(0.04)
                const opposite = deck.localToWorld(new Vector3(0, y, -z))
                expect(opposite.sub(crown).dot(normal)).toBeGreaterThan(0.09)
              }
            }
          }
        }
      }
    }
  } finally {
    rider.dispose()
    board.dispose()
    world.free()
  }
})

it.each(['simple', 'stylized'] as const)('spins only the %s deck between two rail poses', (profile) => {
  const world = new RAPIER.World({ x: 0, y: -14, z: 0 })
  const board = createSkateboard(world)
  const rider = createRider(profile)
  const deck = rider.root.getObjectByName('Board')!
  const stance = rider.root.getObjectByName('Stance')!
  const { motion } = board.state
  const foot = (label: string) =>
    rider.skeleton?.getBoneByName('foot_' + label.toLowerCase()) ??
    rider.root.getObjectByName(label + ' foot')!
  const local = (label: string) => stance.worldToLocal(foot(label).getWorldPosition(new Vector3()))
  try {
    board.state.normal.set(0.13, 1, 0).normalize()
    board.state.heading = 2.4
    motion.railPivot = -0.4
    motion.bend = 0.75
    for (const aerial of ['Kickflip', 'Heelflip', 'Shove-it'] as const) {
      motion.aerial = aerial
      const shove = aerial === 'Shove-it'
      const axis = shove ? new Vector3(0, 1, 0) : new Vector3(0, 0, 1)
      let turn = 0
      const last = new Vector3(1, 0, 0)
      for (let i = 0; i <= 40; i++) {
        const t = (motion.aerialProgress = i / 40)
        motion.noseSlide = Math.max(0, 1 - 4 * t) - Math.max(0, 4 * t - 3)
        motion.railWeight = Math.abs(motion.noseSlide)
        motion.nose = 0.38 * Math.sin(2 * Math.PI * t) - 0.206 * motion.railWeight
        rider.pose(board.state)
        const relative = stance.quaternion.clone().invert().multiply(deck.quaternion)
        const across = new Vector3(1, 0, 0).applyQuaternion(relative)
        turn += Math.atan2(axis.dot(last.clone().cross(across)), last.dot(across))
        last.copy(across)
        const center = stance.worldToLocal(deck.localToWorld(new Vector3(0, 0.085, 0)))
        expect(center.distanceTo(new Vector3(0, 0.085, 0))).toBeLessThan(1e-7)
        for (const label of ['Rear', 'Front']) {
          if (rider.skeleton) expect(foot(label).position.length()).toBeCloseTo(0.416, 7)
          if (t >= 0.25 && t <= 0.75) expect(local(label).y).toBeGreaterThan(0.39)
        }
        if (i === 10) {
          const direction = aerial === 'Kickflip' ? -1 : 1
          expect(local(shove ? 'Rear' : 'Front').x * direction).toBeGreaterThan(0.14)
        }
        if (i === 0 || i === 40) {
          expect(local('Front').y).toBeCloseTo(0.207, 6)
          expect(local('Rear').y).toBeCloseTo(0.186, 6)
        }
      }
      expect(turn / Math.PI).toBeCloseTo(shove ? 1 : aerial === 'Kickflip' ? 2 : -2, 6)
    }
    motion.aerialProgress = NaN
    expect(() => rider.pose(board.state)).toThrow(/aerial progress/)
    board.reset()
    rider.pose(board.state)
    expect(motion.aerial).toBeUndefined()
    expect(motion.aerialProgress).toBeUndefined()
    expect(deck.position.length()).toBe(0)
  } finally {
    rider.dispose()
    board.dispose()
    world.free()
  }
})

it('keeps the original front pivot by default and drops external contacts when skating resumes', () => {
  const world = new RAPIER.World({ x: 0, y: -14, z: 0 })
  const board = createSkateboard(world)
  const rider = createRider()
  const { motion } = board.state
  try {
    motion.noseSlide = -1
    motion.nose = -0.206
    rider.pose(board.state)
    const before = rider.root.position.clone()
    motion.railWeight = 1
    motion.railPivot = -0.4
    rider.pose(board.state)
    expect(rider.root.position.distanceTo(before)).toBeLessThan(1e-8)
    for (const resume of [() => board.releaseSupport(true), () => board.advance(1 / 120), board.reset]) {
      Object.assign(motion, { noseSlide: 1, railPivot: 0.4, railWeight: 1 })
      resume()
      expect(motion.noseSlide).toBe(0)
      expect(motion.railPivot).toBeUndefined()
      expect(motion.railWeight).toBeUndefined()
      rider.pose(board.state)
      expect(rider.root.position.equals(board.state.position)).toBe(true)
    }
    motion.railWeight = NaN
    expect(() => rider.pose(board.state)).toThrow(/support weight/)
  } finally {
    rider.dispose()
    board.dispose()
    world.free()
  }
})

it('uses the same push and ollie targets on either visual profile and supports swapping midair', () => {
  const world = new RAPIER.World({ x: 0, y: -14, z: 0 })
  world.createCollider(RAPIER.ColliderDesc.cuboid(100, 1, 100).setTranslation(0, -1, 0))
  world.step()
  const board = createSkateboard(world)
  const original = createRider()
  let panda = createRider('stylized')
  const point = new Vector3(),
    other = new Vector3()
  const phases = new Set<string>()
  let samples = 0
  try {
    for (let tick = 0; tick < 270; tick++) {
      const state = board.advance(1 / 120, { push: tick < 58 ? 1 : 0, ollie: tick >= 65 && tick < 128 })
      if (tick === 152) {
        expect(state.grounded).toBe(false)
        panda.dispose()
        panda = createRider('stylized')
      }
      original.pose(state)
      panda.pose(state)
      phases.add(state.motion.phase)
      if (state.motion.planted) {
        // Inspect the actual sole after skinning. The control position alone
        // would still pass if a boot were bound to the wrong joint.
        panda.root.updateMatrixWorld(true)
        const foot = panda.skeleton!.bones.findIndex((b) => b.name === 'foot_rear')
        const skin = panda.root.getObjectByName('Panda') as SkinnedMesh
        const { skinIndex, skinWeight } = skin.geometry.attributes
        let bottom = Infinity
        for (let i = 0; i < skinIndex.count; i++) {
          if (skinIndex.getX(i) !== foot || skinWeight.getX(i) !== 1) continue
          const y = skin.getVertexPosition(i, point).applyMatrix4(skin.matrixWorld).y
          bottom = Math.min(y, bottom)
        }
        expect(bottom).toBeCloseTo(0, 5)
        samples++
      }
      for (const target of [
        'Hips',
        'Board',
        'Rear foot',
        'Front foot',
        'Rear hand',
        'Front hand',
        'Front knee',
        'Rear knee',
      ]) {
        original.root.getObjectByName(target)!.getWorldPosition(point)
        panda.root.getObjectByName(target)!.getWorldPosition(other)
        expect(point.distanceTo(other)).toBeLessThan(1e-7)
      }
    }
    expect(samples).toBeGreaterThan(8)
    for (const phase of ['push', 'load', 'pop', 'float', 'descend', 'land'])
      expect(phases.has(phase)).toBe(true)
  } finally {
    original.dispose()
    panda.dispose()
    board.dispose()
    world.free()
  }
})

it('binds ink and cloth to a common skeleton with normalized blended weights', () => {
  const rider = createRider('stylized')
  try {
    const skeleton = rider.skeleton!
    const skins = rider.root.children.filter((m): m is SkinnedMesh => m instanceof SkinnedMesh)
    expect(skins).toHaveLength(2)
    expect(skeleton.bones).toHaveLength(25)
    expect(new Set(skeleton.bones.map((b) => b.name)).size).toBe(skeleton.bones.length)
    for (const skin of skins) {
      expect(skin.skeleton).toBe(skeleton)
      const { skinIndex, skinWeight, position } = skin.geometry.attributes
      expect(skinIndex.count).toBe(position.count)
      expect(skinWeight.count).toBe(position.count)
      const blended = new Set<string>()
      for (let i = 0; i < position.count; i++) {
        let total = 0
        for (let k = 0; k < 4; k++) {
          const joint = skeleton.bones[skinIndex.getComponent(i, k)]
          const w = skinWeight.getComponent(i, k)
          if (!joint || !(w >= 0 && w <= 1)) throw Error('Invalid vertex influence')
          if (w > 0.05 && w < 0.95) blended.add(joint.name)
          total += w
        }
        if (Math.abs(total - 1) > 1e-6) throw Error('Unnormalized vertex')
      }
      for (const joint of [
        'spine',
        'forearm_rear',
        'upperArm_front',
        'shin_front',
        'thigh_rear',
        'tail_3',
      ]) {
        expect(blended.has(joint)).toBe(true)
      }
    }
  } finally {
    rider.dispose()
  }
})

it('lets either paw reach a local point independently on a bank and resets without drift', () => {
  const world = new RAPIER.World({ x: 0, y: -14, z: 0 })
  const board = createSkateboard(world)
  const rider = createRider('stylized')
  const parent = new Scene()
  parent.position.set(10, 3, -8)
  parent.rotation.y = 1.24
  parent.add(rider.root)
  const local = (id: string) =>
    rider.root.worldToLocal(rider.skeleton!.getBoneByName(id)!.getWorldPosition(new Vector3()))
  try {
    const state = board.state
    state.position.set(2, 1, 4)
    state.normal.set(0.15, 1, -0.35).normalize()
    state.heading = -0.91
    rider.pose(state)
    const before = local('hand_front')
    const other = local('hand_rear')
    const shoulder = local('upperArm_front')
    const target = shoulder.clone().add(new Vector3(-0.34, 0.16, -0.14))
    const saved = target.clone()
    rider.pose(state, { frontHand: target })
    expect(local('hand_front').distanceTo(saved)).toBeLessThan(1e-7)
    expect(local('hand_rear').distanceTo(other)).toBeLessThan(1e-7)
    expect(target.equals(saved)).toBe(true)
    const rearHand = local('upperArm_rear').add(new Vector3(0.17, 0.1, 0.37))
    rider.pose(state, { frontHand: new Vector3(4, 4, 4), rearHand })
    expect(local('hand_front').distanceTo(shoulder)).toBeCloseTo(0.555, 6)
    expect(local('hand_rear').distanceTo(rearHand)).toBeLessThan(1e-7)
    expect(() => rider.pose(state, { rearHand: new Vector3(NaN, 1, 2) })).toThrow(/finite/)
    rider.pose(state)
    expect(local('hand_front').distanceTo(before)).toBeLessThan(1e-7)
    expect(local('hand_rear').distanceTo(other)).toBeLessThan(1e-7)
  } finally {
    rider.dispose()
    board.dispose()
    world.free()
  }
})

it('keeps both legs within reach on the fastest repeated pushes', () => {
  const world = new RAPIER.World({ x: 0, y: -14, z: 0 })
  world.createCollider(RAPIER.ColliderDesc.cuboid(1000, 1, 1000).setTranslation(0, -1, 0))
  world.step()
  const board = createSkateboard(world, { pushSpeed: 12, pushImpulse: 4 })
  const rider = createRider('stylized')
  try {
    let error = 0,
      top = 0
    const legs = ['shin_front', 'foot_front', 'shin_rear', 'foot_rear'].map((id) =>
      rider.skeleton!.getBoneByName(id)!,
    )
    for (let i = 0; i < 540; i++) {
      const state = board.advance(1 / 120, { push: 1, steer: i < 260 ? 0 : Math.sin(i * 0.05) })
      rider.pose(state)
      top = Math.max(top, state.speed)
      for (const bone of legs) error = Math.max(error, Math.abs(bone.position.length() - 0.416))
    }
    expect(top).toBeGreaterThan(11.9)
    expect(error).toBeLessThan(1e-7)
    // A long push into a carve used to pull the shin through the tongue of
    // the boot. Check the local angle between the shin and collar at peak lift.
    board.reset()
    board.configure({ grip: 15, ollieSpeed: 7 })
    const boot = rider.skeleton!.bones.indexOf(legs[3])
    const skin = rider.root.getObjectByName('Panda') as SkinnedMesh
    const vertex = new Vector3()
    let clearance = Infinity
    for (let i = 0; i <= 211; i++) {
      rider.pose(board.advance(1 / 120, { push: 1, steer: i > 180 ? -1 : 0 }))
      if (i < 200) continue
      rider.root.updateMatrixWorld(true)
      const { skinIndex } = skin.geometry.attributes
      for (let j = 0; j < skinIndex.count; j++) {
        if (skinIndex.getX(j) !== boot) continue
        const height = skin.getVertexPosition(j, vertex).applyMatrix4(skin.matrixWorld).y
        clearance = Math.min(clearance, height)
      }
    }
    expect(clearance).toBeGreaterThan(0)
    expect(clearance).toBeLessThan(0.01)
    const ankle = legs[3]
    const collar = new Vector3(0, 1, 0).applyQuaternion(ankle.quaternion)
    expect(board.state.motion.heel).toBeGreaterThan(0.3)
    expect(board.state.motion.sweep).toBeLessThan(0.351)
    expect(collar.angleTo(ankle.position.clone().negate())).toBeLessThan(Math.PI / 4)
  } finally {
    rider.dispose()
    board.dispose()
    world.free()
  }
})

it('batches the avatar and releases all geometry, materials, the palette and the toon ramp exactly once', () => {
  const scene = new Scene()
  const rider = createRider('stylized')
  rider.skeleton!.computeBoneTexture()
  let paletteDisposals = 0
  rider.skeleton!.boneTexture!.addEventListener('dispose', () => paletteDisposals++)
  scene.add(rider.root)
  const materials = new Set()
  let draws = 0,
    triangles = 0,
    geometryDisposals = 0,
    materialDisposals = 0,
    rampDisposals = 0
  rider.root.traverse((mesh) => {
    if (!(mesh instanceof Mesh)) return
    draws++
    triangles += mesh.geometry.index!.count / 3
    mesh.geometry.addEventListener('dispose', () => geometryDisposals++)
    if (materials.has(mesh.material)) return
    materials.add(mesh.material)
    mesh.material.addEventListener('dispose', () => materialDisposals++)
    if (mesh.material instanceof MeshToonMaterial)
      mesh.material.gradientMap!.addEventListener('dispose', () => rampDisposals++)
  })
  expect(draws).toBe(4)
  expect(triangles).toBeLessThan(45_000)
  rider.dispose()
  rider.dispose()
  expect(scene.children).toHaveLength(0)
  expect(geometryDisposals).toBe(draws)
  expect(materialDisposals).toBe(2)
  expect(rampDisposals).toBe(1)
  expect(paletteDisposals).toBe(1)
})
