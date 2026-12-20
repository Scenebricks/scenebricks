import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { createPanda } from './panda'
import type { createSkateboard } from './index'

type Panda = ReturnType<typeof createPanda>
type Limb = {
  parts?: ReturnType<Panda['limb']>
  foot: T.Group
  hip: T.Vector3
  knee: T.Vector3
  shoulder: T.Vector3
  elbow: T.Vector3
}
type Joint = {
  bone: T.Bone
  index: number
  point: T.Vector3
  direction: T.Quaternion
  set: (position: T.Vector3, rotation: T.Quaternion) => void
}

/** Convert construction frames into one joint hierarchy with a shared skin for paint and ink. */
export function bindPanda(
  root: T.Group,
  hips: T.Group,
  head: T.Group,
  stance: T.Group,
  panda: Panda,
  limbs: Limb[],
) {
  const bones: T.Bone[] = []
  const inverse = new T.Quaternion()
  function joint(name: string, parent?: Joint): Joint {
    const bone = new T.Bone()
    bone.name = name
    const index = bones.push(bone) - 1
    const node = parent?.bone ?? root
    node.add(bone)
    const point = new T.Vector3()
    const direction = new T.Quaternion()
    // The solver works in the riding surface's axes. Only the parent-relative
    // result is stored on the bone, so a translated or banked host works too.
    return {
      bone,
      index,
      point,
      direction,
      set(position, rotation) {
        point.copy(position)
        direction.copy(rotation)
        bone.position.copy(point)
        bone.quaternion.copy(direction)
        if (parent) {
          inverse.copy(parent.direction).invert()
          bone.position.sub(parent.point).applyQuaternion(inverse)
          bone.quaternion.premultiply(inverse)
        }
      },
    }
  }

  const pelvis = joint('pelvis')
  const spine = joint('spine', pelvis)
  const chest = joint('chest', spine)
  const neck = joint('neck', chest)
  const skull = joint('head', neck)
  const eyes = joint('eyes', skull)
  const chains = limbs.map((limb, index) => {
    const side = index ? 'rear' : 'front'
    const upper = joint('upperArm_' + side, chest)
    const lower = joint('forearm_' + side, upper)
    const hand = joint('hand_' + side, lower)
    const thigh = joint('thigh_' + side, pelvis)
    const shin = joint('shin_' + side, thigh)
    const foot = joint('foot_' + side, shin)
    const pad = joint('pad_' + side, shin)
    return { limb, parts: limb.parts!, upper, lower, hand, thigh, shin, foot, pad }
  })
  const { brush } = panda
  const tail: Joint[] = []
  const path: T.Vector3[] = []
  for (let i = 0; i <= 4; i++) {
    tail.push(joint('tail_' + (i + 1), tail.at(-1) ?? pelvis))
    const anchor = brush.path.getPointAt(i / 4)
    if (i) anchor.sub(brush.path.getPointAt((i - 1) / 4))
    path.push(anchor)
  }
  const p = new T.Vector3()
  const q = new T.Quaternion()
  const z = new T.Vector3(0, 0, 1)
  const x = new T.Vector3(1, 0, 0)
  const turn = new T.Quaternion()
  function update(state?: ReturnType<typeof createSkateboard>['state']) {
    const { position, quaternion } = hips
    const m = state?.motion
    const lean = state?.lean ?? 0
    pelvis.set(position, quaternion)
    spine.set(
      p.set(0, 0.16, 0).applyQuaternion(quaternion).add(position),
      q.copy(quaternion).multiply(turn.setFromAxisAngle(z, -0.08 * lean)),
    )
    chest.set(p.set(0, 0.345, 0).applyQuaternion(quaternion).add(position), quaternion)
    neck.set(
      p.set(0, 0.466, 0).applyQuaternion(quaternion).add(position),
      q.identity().slerp(head.quaternion, 0.38).premultiply(quaternion),
    )
    skull.set(
      p.copy(head.position).applyQuaternion(quaternion).add(position),
      q.multiplyQuaternions(quaternion, head.quaternion),
    )
    eyes.set(
      p.copy(panda.eyes.position).multiply(head.scale).applyQuaternion(skull.direction).add(skull.point),
      skull.direction,
    )
    eyes.bone.scale.y = panda.eyes.scale.y
    for (const { limb, parts, upper, lower, hand, thigh, shin, foot, pad } of chains) {
      upper.set(limb.shoulder, parts.upper.quaternion)
      lower.set(limb.elbow, parts.lower.quaternion)
      hand.set(parts.glove.position, parts.glove.quaternion)
      thigh.set(limb.hip, parts.thigh.quaternion)
      shin.set(limb.knee, parts.shin.quaternion)
      foot.set(
        p.copy(limb.foot.position).applyQuaternion(stance.quaternion),
        q.multiplyQuaternions(stance.quaternion, limb.foot.quaternion),
      )
      pad.set(parts.kneePad.position, parts.kneePad.quaternion)
    }
    tail[0].set(brush.model.position, brush.model.quaternion)
    for (let i = 1; i < tail.length; i++) {
      const prev = tail[i - 1]
      const curl = m ? m.weight * -0.075 + m.impact * 0.18 + m.spread * 0.11 : 0
      q.copy(prev.direction)
        .multiply(turn.setFromAxisAngle(x, (curl * i) / 4))
        .multiply(turn.setFromAxisAngle(z, lean * 0.075))
      tail[i].set(p.copy(path[i]).applyQuaternion(prev.direction).add(prev.point), q)
    }
  }
  update()
  root.updateMatrixWorld(true)
  const skeleton = new T.Skeleton(bones)
  const batches = new Map<T.Material, T.BufferGeometry[]>()
  type Blend = (position: T.BufferAttribute | T.InterleavedBufferAttribute, i: number) => void
  let a = 0,
    b = 0,
    t = 0
  function mix(first: Joint, second: Joint, fraction: number) {
    a = first.index
    b = second.index
    t = fraction
  }
  function skin(group: T.Group, primary: Joint, blend?: Blend) {
    for (const part of [...group.children]) {
      if (!(part instanceof T.Mesh)) continue
      const geo: T.BufferGeometry = part.geometry
      const positions = geo.getAttribute('position')
      const indices = new Uint16Array(4 * positions.count)
      const weights = new Float32Array(4 * positions.count)
      mix(primary, primary, 0)
      for (let i = 0; i < positions.count; i++) {
        blend?.(positions, i)
        indices[4 * i] = a
        indices[4 * i + 1] = b
        weights[4 * i] = 1 - t
        weights[4 * i + 1] = t
      }
      geo.setAttribute('skinIndex', new T.BufferAttribute(indices, 4))
      geo.setAttribute('skinWeight', new T.BufferAttribute(weights, 4))
      geo.applyMatrix4(part.matrixWorld)
      if (!batches.has(part.material)) batches.set(part.material, [])
      batches.get(part.material)!.push(geo)
      part.removeFromParent()
    }
  }
  const smooth = T.MathUtils.smoothstep
  skin(panda.jersey, pelvis, (v, i) => {
    const h = v.getY(i)
    if (h < 0.16) mix(pelvis, spine, smooth(h, 0.025, 0.16))
    else mix(spine, chest, smooth(h, 0.16, 0.345))
  })
  skin(panda.face, skull)
  skin(panda.eyes, eyes)
  skin(brush.model, tail[0], (_v, i) => {
    const u = brush.along(i) * (tail.length - 1)
    const segment = Math.min(Math.floor(u), tail.length - 2)
    mix(tail[segment], tail[segment + 1], u - segment)
  })
  // Blend the cloth at the joints. Soles and protective gear stay rigid.
  for (const { parts, upper, lower, hand, thigh, shin, foot, pad } of chains) {
    skin(parts.upper, upper, (v, i) => {
      const y = v.getY(i)
      if (y < 0) mix(upper, chest, 0.32 * smooth(-y, 0.075, 0.238))
      else mix(upper, lower, smooth(y, 0.052, 0.288))
    })
    skin(parts.lower, lower, (v, i) => mix(lower, upper, smooth(-v.getY(i), 0.052, 0.288)))
    skin(parts.thigh, thigh, (v, i) => {
      const y = v.getY(i)
      if (y < 0) mix(thigh, pelvis, 0.44 * smooth(-y, 0.115, 0.215))
      else mix(thigh, shin, 0.26 * smooth(y, 0.105, 0.21))
    })
    skin(parts.shin, shin, (v, i) => mix(shin, thigh, 0.31 * smooth(-v.getY(i), 0.09, 0.205)))
    skin(parts.glove, hand)
    skin(parts.kneePad, pad)
    skin(parts.shoe, foot)
  }
  for (const [material, parts] of batches) {
    const geometry = mergeGeometries(parts)
    for (const part of parts) part.dispose()
    const mesh = new T.SkinnedMesh(geometry, material)
    mesh.name = material.side === T.BackSide ? 'Ink' : 'Panda'
    mesh.castShadow = mesh.receiveShadow = material.side !== T.BackSide
    mesh.bind(skeleton, new T.Matrix4())
    // The bounds of the rest pose alone exclude extended hands and the tail.
    mesh.boundingSphere = new T.Sphere(new T.Vector3(0, 0.9, 0), 2)
    root.add(mesh)
  }
  return { skeleton, update }
}
