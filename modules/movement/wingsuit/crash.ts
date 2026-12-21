import RAPIER from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
import type { FloorAt } from './index'

type Transform = { position: Vector3; quaternion: Quaternion }
/** A world-space torso with five directly attached local pivots. Metres,
 * -Z forward in flight, +Z down each limb. Dimensions fit the compact pilot. */
export interface FlightCrashRig {
  root: Transform
  head: Transform
  arms: readonly Transform[]
  legs: readonly Transform[]
}
type Link = {
  node: Transform
  rest: Quaternion
  body: RAPIER.RigidBody
  limit: number
}
const dt = 1 / 120
const alongZ = new Quaternion(Math.SQRT1_2, 0, 0, Math.SQRT1_2)
const zero = new Vector3()

// Follow a slide down a long cliff without meshing the whole course.
// Rapier stores columns along X, with each column running along Z.
function groundPatch(world: RAPIER.World, height: FloorAt) {
  const cells = 24,
    step = 0.5
  const heights = new Float32Array((cells + 1) ** 2)
  const scale = new Vector3(cells * step, 1, cells * step)
  let ground: RAPIER.Collider | undefined
  let cx = 0,
    cz = 0
  return (x: number, z: number) => {
    if (ground && Math.max(Math.abs(x - cx), Math.abs(z - cz)) < 3) return
    const nextX = Math.round(x),
      nextZ = Math.round(z)
    let i = 0
    for (let u = -cells / 2; u <= cells / 2; u++) {
      for (let v = -cells / 2; v <= cells / 2; v++) {
        heights[i++] = height(nextX + u * step, nextZ + v * step)
      }
    }
    if (ground) world.removeCollider(ground, true)
    cx = nextX
    cz = nextZ
    const desc = RAPIER.ColliderDesc.heightfield(
      cells,
      cells,
      heights,
      scale,
      RAPIER.HeightFieldFlags.FIX_INTERNAL_EDGES,
    )
    ground = world.createCollider(desc.setTranslation(cx, 0, cz).setFriction(0.68))
  }
}

/** Optional post-impact hand-off. Await RAPIER.init() before begin().
 * A water level enables damped flotation where floorAt <= waterLevel.
 * The post-impact speed is capped at 11 m/s. Contact uses a local 0.5 m
 * height grid. Small obstacles, overhangs and self-collision are omitted.
 * advance() writes into the passed rig until reset() restores its starting pose. */
export function createFlightCrash(floorAt: FloorAt, waterLevel?: number) {
  if (waterLevel !== undefined && !Number.isFinite(waterLevel)) throw RangeError('Invalid water level')
  const state = { active: false, floating: false, bodyCount: 0, time: 0, focus: new Vector3() }
  let teardown: (() => void) | undefined, step: (() => void) | undefined
  let disposed = false,
    remainder = 0
  function floor(x: number, z: number) {
    const h = floorAt(x, z)
    if (!Number.isFinite(h)) throw RangeError('Expected finite terrain height')
    return h
  }
  function reset() {
    teardown?.()
    step = teardown = undefined
    state.active = state.floating = false
    state.bodyCount = state.time = remainder = 0
    state.focus.setScalar(0)
  }
  function begin({ root, head, arms, legs }: FlightCrashRig, velocity: Vector3) {
    if (disposed) throw Error('Flight crash disposed')
    if (arms.length !== 2 || legs.length !== 2 || !Number.isFinite(velocity.lengthSq()))
      throw RangeError('Invalid crash inputs')
    for (const node of [root, head, ...arms, ...legs]) {
      if (
        !Number.isFinite(node.position.lengthSq()) ||
        !(Math.abs(node.quaternion.lengthSq() - 1) < 0.001)
      )
        throw RangeError('Invalid crash transform')
    }
    reset()
    const start = root.position.clone(),
      frame = root.quaternion.clone()
    const { x, y, z } = start
    const h = floor(x, z)
    const normal = new Vector3(
      floor(x - 0.5, z) - floor(x + 0.5, z),
      1,
      floor(x, z - 0.5) - floor(x, z + 0.5),
    ).normalize()
    // Correct the clearance of the flight sphere on steep banks.
    const origin = start.clone().addScaledVector(normal, Math.max(0, 0.6 - (y - h) * normal.y))
    const v = velocity.clone().clampLength(0, 11)
    const spin = new Vector3()
      .crossVectors(normal, v)
      .multiplyScalar(0.49)
      .addScaledVector(normal, v.length() * 0.24)
      .addScaledVector(v, v.x < 0 ? -0.48 : 0.48)
    const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 })
    world.timestep = dt
    const links: Link[] = []
    teardown = () => {
      world.free()
      root.position.copy(start)
      root.quaternion.copy(frame)
      for (const { node, rest } of links) node.quaternion.copy(rest)
    }
    const ground = groundPatch(world, (u, w) => {
      const level = floor(u, w)
      return waterLevel !== undefined && level <= waterLevel ? waterLevel - 1.2 : level
    })
    function createBody(
      position: Vector3,
      rotation: Quaternion,
      shape: RAPIER.ColliderDesc,
      mass: number,
    ) {
      const body = world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(position.x, position.y, position.z)
          .setRotation(rotation)
          .setAngvel(spin)
          .setCcdEnabled(true)
          .setAdditionalSolverIterations(4)
          .setLinearDamping(0.55)
          .setAngularDamping(0.8),
      )
      // Never collide the overlapping joint capsules with each other.
      world.createCollider(shape.setMass(mass).setCollisionGroups(0x00020001).setRestitution(0.13), body)
      // Match velocities at the pivots, including the motion imparted by spin.
      const offset = new Vector3().copy(body.worldCom()).sub(origin)
      body.setLinvel(offset.crossVectors(spin, offset).add(v), true)
      return body
    }
    try {
      ground(x, z)
      const torso = createBody(
        origin,
        frame,
        RAPIER.ColliderDesc.capsule(0.14, 0.22).setRotation(alongZ),
        5,
      )
      function attach(node: Transform, shape: RAPIER.ColliderDesc, mass: number, limit: number) {
        const p = node.position.clone().applyQuaternion(frame).add(origin)
        const body = createBody(p, frame.clone().multiply(node.quaternion), shape, mass)
        const joint = RAPIER.JointData.spherical(node.position, zero)
        world.createImpulseJoint(joint, torso, body, true)
        links.push({ node, rest: node.quaternion.clone(), body, limit })
      }
      attach(head, RAPIER.ColliderDesc.ball(0.31), 2, 0.5)
      for (const arm of arms)
        attach(
          arm,
          RAPIER.ColliderDesc.capsule(0.27, 0.098).setRotation(alongZ).setTranslation(0, 0, 0.36),
          0.8,
          1.55,
        )
      for (const leg of legs)
        attach(
          leg,
          RAPIER.ColliderDesc.capsule(0.32, 0.12).setRotation(alongZ).setTranslation(0, 0, 0.43),
          1.25,
          1.08,
        )
      const bodies = [torso, ...links.map((link) => link.body)]
      state.bodyCount = bodies.length
      state.focus.copy(start)
      state.active = true
      const inverse = new Quaternion(),
        delta = new Quaternion()
      const omega = new Vector3(),
        correction = new Vector3()
      step = () => {
        const center = torso.translation()
        ground(center.x, center.z)
        state.floating = false
        if (waterLevel !== undefined) {
          for (const body of bodies) {
            const p = body.worldCom()
            if (p.y > waterLevel + 0.32 || floor(p.x, p.z) > waterLevel) continue
            if (body === torso) state.floating = true
            // Arcade flotation at each centre of mass, not a fluid solver.
            const speed = body.linvel()
            const lift = 9.81 + (waterLevel + 0.07 - p.y) * 67 - speed.y * 10
            body.applyImpulse(
              correction.set(-speed.x * 3, lift, -speed.z * 3).multiplyScalar(body.mass() * dt),
              true,
            )
            body.setAngvel(omega.copy(body.angvel()).multiplyScalar(0.98), true)
          }
        }
        // Relative angular springs stiffen at the cone boundaries while
        // the joint solver keeps the anchors together during contacts.
        for (const { body, rest, limit } of links) {
          delta.copy(body.rotation()).invert().premultiply(rest).premultiply(root.quaternion)
          const angle = 2 * Math.acos(Math.min(1, Math.abs(delta.w)))
          const pull = 8 * angle + 650 * Math.max(0, angle - limit * 0.74)
          correction
            .set(delta.x, delta.y, delta.z)
            .normalize()
            .multiplyScalar(delta.w < 0 ? -pull : pull)
          omega.copy(body.angvel()).sub(torso.angvel()).multiplyScalar(-3).add(correction)
          body.setAngvel(omega.multiplyScalar(dt).add(body.angvel()), true)
        }
        world.step()
        root.position.copy(torso.translation())
        root.quaternion.copy(torso.rotation()).normalize()
        inverse.copy(root.quaternion).invert()
        for (const { node, body, rest, limit } of links) {
          const q = node.quaternion.copy(body.rotation()).premultiply(inverse).normalize()
          q.rotateTowards(rest, Math.max(0, q.angleTo(rest) - limit))
        }
        state.focus.copy(root.position).lerp(links[0].body.translation(), 0.18)
        state.time += dt
      }
    } catch (error) {
      reset()
      throw error
    }
  }
  function advance(seconds: number) {
    if (disposed) throw Error('Flight crash disposed')
    if (!Number.isFinite(seconds) || seconds < 0) throw RangeError('Invalid crash timestep')
    if (!step) return
    remainder += Math.min(seconds, 0.25)
    while (remainder + 1e-10 >= dt) {
      step()
      remainder -= dt
    }
  }
  function dispose() {
    reset()
    disposed = true
  }
  return { begin, advance, reset, dispose, state }
}
