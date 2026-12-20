import RAPIER from '@dimforge/rapier3d-compat'
import { Object3D, Quaternion, Vector3 } from 'three'
import type { createRider } from '../../vehicles/skateboard/rider'
import type { FallState } from './index'

export type Rider = ReturnType<typeof createRider>
const down = new Vector3(0, -1, 0)
const flip = new Quaternion(1, 0, 0, 0)
const axisX = new Vector3(1, 0, 0)
const axisY = new Vector3(0, 1, 0)
const axisZ = new Vector3(0, 0, 1)

/** All angles are relative to the riding surface at the moment of release. */
function torso(pitch: number, yaw: number, roll = 0) {
  return new Quaternion()
    .setFromAxisAngle(axisX, pitch)
    .multiply(new Quaternion().setFromAxisAngle(axisZ, roll))
    .multiply(new Quaternion().setFromAxisAngle(axisY, yaw))
}

function limb(x: number, y: number, z: number) {
  return new Quaternion().setFromUnitVectors(down, new Vector3(x, y, z).normalize()).multiply(flip)
}

// Approximate an angular spring with a damped, bounded torque impulse. Transform
// the requested angular velocity change through each body's world inertia.
function motor() {
  const delta = new Quaternion()
  const change = new Vector3(),
    torque = new Vector3()
  return (body: RAPIER.RigidBody, goal: Quaternion, gain: number, dt: number) => {
    if (gain === 0) return
    delta.copy(body.rotation()).invert().premultiply(goal).normalize()
    const sign = delta.w < 0 ? -1 : 1
    const omega = body.angvel()
    change
      .set(delta.x, delta.y, delta.z)
      .multiplyScalar(sign * 36)
      .clampLength(0, 12)
    change
      .sub(omega)
      .multiplyScalar(1 - Math.exp(-dt * gain))
      .clampLength(0, 3)
    const { x, y, z } = change
    const m = body.effectiveAngularInertia()
    torque.set(
      m.m11 * x + m.m12 * y + m.m13 * z,
      m.m21 * x + m.m22 * y + m.m23 * z,
      m.m31 * x + m.m32 * y + m.m33 * z,
    )
    body.applyTorqueImpulse(torque, true)
  }
}

/** Create the physical island only during a spill. World coordinates match the scene. */
export function release(world: RAPIER.World, rider: Rider, velocity: Vector3, speed: number, slide = 0) {
  const root = rider.root
  root.updateMatrixWorld(true)
  const frame = root.quaternion.clone()
  // A sideways stance changes the starting pose, but the launch impulse
  // stays along travel. Otherwise high force can reverse a balance fall.
  const forward = slide
    ? new Vector3(0, 0, -1).applyAxisAngle(axisY, slide * Math.PI * 0.5).applyQuaternion(frame)
    : new Vector3(-0.18, 0, -1).normalize().applyQuaternion(frame)
  const right = new Vector3(1, 0, 0).applyQuaternion(frame)
  const initial = velocity.clone().clampLength(0, 8)
  const motorStep = motor()
  const goal = new Quaternion()
  const scratch = new Vector3(),
    q = new Quaternion()
  const bone = (name: string) => rider.skeleton!.getBoneByName(name)!
  const bodies: RAPIER.RigidBody[] = []
  const links: {
    node: Object3D
    body: RAPIER.RigidBody
    start: Quaternion
    target: Quaternion
    strength: number
  }[] = []
  const contacts: { shape: RAPIER.Collider; hand: boolean; velocity: Vector3 }[] = []
  const deck = root.getObjectByName('Board')!
  const ball = RAPIER.ColliderDesc.ball
  function bodyFor(node: Object3D, drive: Quaternion, strength: number, extra: number) {
    const pos = node.getWorldPosition(new Vector3())
    const start = node.getWorldQuaternion(new Quaternion())
    const v = initial.clone().addScaledVector(forward, extra * speed)
    if (node === deck) v.multiplyScalar(0.74).addScaledVector(right, 1.25)
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(pos.x, pos.y, pos.z)
        .setRotation(start)
        .setLinvel(v.x, v.y, v.z)
        .setLinearDamping(node === deck ? 1.35 : 0.68)
        .setAngularDamping(node === deck ? 2 : 3.6)
        .setAdditionalSolverIterations(5)
        .setCcdEnabled(true)
        .setCanSleep(false),
    )
    bodies.push(body)
    links.push({ node, body, start, target: drive.premultiply(frame), strength })
    return body
  }
  function shape(
    body: RAPIER.RigidBody,
    desc: RAPIER.ColliderDesc,
    mass: number,
    part: 'paw' | 'board' | 'body' = 'body',
  ) {
    // Membership 2, filter 1. Terrain uses Rapier's default groups. Neighbouring
    // capsules intentionally overlap at the joints and must not repel each other.
    const collider = world.createCollider(
      desc
        .setMass(mass)
        .setCollisionGroups(0x00020001)
        .setFriction(part === 'board' ? 0.19 : part === 'paw' ? 1.25 : 0.76)
        .setRestitution(0.02),
      body,
    )
    if (part !== 'board')
      contacts.push({ shape: collider, hand: part === 'paw', velocity: new Vector3() })
  }
  function join(parent: RAPIER.RigidBody, child: RAPIER.RigidBody) {
    const anchor = new Vector3()
      .copy(child.translation())
      .sub(parent.translation())
      .applyQuaternion(q.copy(parent.rotation()).invert())
    world.createImpulseJoint(
      RAPIER.JointData.spherical(anchor, { x: 0, y: 0, z: 0 }),
      parent,
      child,
      true,
    )
  }
  function capsule(length: number, radius: number) {
    return RAPIER.ColliderDesc.capsule(length * 0.5 - radius, radius).setTranslation(0, length * 0.5, 0)
  }
  const pelvis = bodyFor(bone('pelvis'), torso(-0.7, 0.27), 26, 0.58)
  shape(pelvis, ball(0.254), 5.5)
  const trunk = bodyFor(bone('spine'), torso(-1.19, 0.12, 0.08), 32, 0.95)
  shape(trunk, RAPIER.ColliderDesc.capsule(0.083, 0.224).setTranslation(0, 0.126, 0), 6)
  join(pelvis, trunk)
  const neck = bodyFor(bone('neck'), torso(-0.68, 0.26), 34, 1.12)
  const skull = bone('head').position
  shape(neck, ball(0.371).setTranslation(skull.x, skull.y, skull.z), 2.4)
  join(trunk, neck)
  for (const side of ['front', 'rear']) {
    const s = side === 'front' ? 1 : -1
    const arm = bodyFor(bone('upperArm_' + side), limb(s * 0.36, -0.76, -0.52), 75, 0.91)
    shape(arm, capsule(0.285, 0.094), 1.1)
    join(trunk, arm)
    const forearm = bodyFor(bone('forearm_' + side), limb(-s * 0.12, -0.88, -0.45), 68, 0.99)
    shape(forearm, capsule(0.27, 0.082), 0.82)
    shape(forearm, ball(0.11).setTranslation(0, 0.27, 0), 0.38, 'paw')
    join(arm, forearm)
    const thigh = bodyFor(bone('thigh_' + side), limb(s * 0.42, -0.86, 0.14 - s * 0.43), 39, 0.25)
    shape(thigh, capsule(0.416, 0.117), 2.7)
    join(pelvis, thigh)
    const shin = bodyFor(bone('shin_' + side), limb(s * 0.12, -0.23, 0.95), 37, -0.11)
    // Extend to the knee pad and the shoe, not just the trouser leg.
    shape(shin, RAPIER.ColliderDesc.capsule(0.143, 0.139).setTranslation(0, 0.143, 0), 1.6)
    shape(shin, ball(0.136).setTranslation(0, 0.416, 0), 0.58)
    join(thigh, shin)
  }
  const loose = bodyFor(deck, new Quaternion(), 0, -0.14)
  shape(loose, RAPIER.ColliderDesc.cuboid(0.12, 0.055, 0.45).setTranslation(0, 0.055, 0), 1.7, 'board')
  loose.setAngvel(scratch.set(0, 1.55, 0.19).applyQuaternion(frame), true)
  trunk.setAngvel(scratch.set(-2.3, 0, 0.23).applyQuaternion(frame), true)

  const anchor = new Vector3()
  const parentQ = new Quaternion()
  const others: RAPIER.Collider[] = []
  const eyes = bone('eyes')
  // Drive the bound skeleton in hierarchy order, retaining bind translations.
  // Moving the root with the hips also moves the skin's culling volume.
  function sync(state: FallState) {
    root.position.copy(pelvis.translation())
    root.position.y -= 0.72
    root.updateMatrixWorld(true)
    for (const { node, body } of links) {
      node.parent!.getWorldQuaternion(parentQ).invert()
      node.quaternion.copy(body.rotation()).premultiply(parentQ).normalize()
      if (body === pelvis || body === loose)
        node.position.copy(body.translation()).sub(root.position).applyQuaternion(parentQ)
      node.updateMatrixWorld(true)
    }
    eyes.scale.y = state.handContact ? 0.19 : 0.76
    state.focus.copy(pelvis.translation()).lerp(neck.translation(), 0.47)
  }
  function step(dt: number, state: FallState, balance: number) {
    const time = state.elapsed
    const u = Math.min(1, time / 0.16)
    for (const part of links) {
      if (!part.strength) continue
      goal.slerpQuaternions(part.start, part.target, u * u * (3 - 2 * u))
      const soften = state.phase === 'down' ? 0.24 : state.handContact ? 0.64 : 1
      motorStep(part.body, goal, part.strength * balance * soften, dt)
    }
    for (const c of contacts) c.velocity.copy(c.shape.parent()!.velocityAtPoint(c.shape.translation()))
    world.step()
    let hits = 0
    for (const c of contacts) {
      others.length = 0
      world.contactPairsWith(c.shape, (other) => {
        others.push(other)
      })
      for (const other of others)
        world.contactPair(c.shape, other, (m, flipped) => {
          const n = m.normal()
          for (let j = 0; j < m.numSolverContacts(); j++) {
            if (m.solverContactDist(j) > 0.002) continue
            hits++
            const incoming = c.velocity.dot(n) * (flipped ? -1 : 1)
            state.peakImpact = Math.max(state.peakImpact, incoming)
            if (c.hand && !state.handContact) {
              state.handContact = true
              state.contactPoint.copy(m.solverContactPoint(j)!)
            }
          }
        })
    }
    sync(state)
    return hits
  }
  return {
    count: bodies.length,
    step,
    position: () => anchor.copy(pelvis.translation()),
    dispose() {
      for (const body of bodies) world.removeRigidBody(body)
    },
  }
}
