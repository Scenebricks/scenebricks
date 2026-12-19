import { expect, test, vi } from 'vitest'
import * as T from 'three'
import { createCharacterRig, createCharacterView, type State } from '../packages/core'
import { createBody } from '../apps/playground/characters'
import { course } from '../apps/playground/course'
import { createController } from '../modules/movement/third-person'
import { createRopeSwing } from '../modules/traversal/rope-swing'

function state(): State {
  return {
    position: { x: 3, y: 0, z: 2 },
    velocity: { x: 0, y: 0, z: 0 },
    facing: Math.PI / 2,
    mode: 'idle',
    time: 0,
    grounded: true,
    ropeLength: 0,
  }
}
function skeleton() {
  const model = new T.Group()
  const hip = new T.Bone(),
    hand = new T.Bone()
  hip.name = 'Pelvis'
  hand.name = 'Hand'
  hip.add(hand)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute([0, 0, 0], 3))
  geometry.setAttribute('skinIndex', new T.Uint16BufferAttribute([1, 0, 0, 0], 4))
  geometry.setAttribute('skinWeight', new T.Float32BufferAttribute([1, 0, 0, 0], 4))
  const skin = new T.SkinnedMesh(geometry, new T.MeshBasicMaterial())
  skin.add(hip)
  skin.bind(new T.Skeleton([hip, hand]))
  model.add(skin)
  return { model, hand, hip, skin }
}
const frameAt = (name: string, y: number) =>
  new T.AnimationClip(name, 1, [new T.VectorKeyframeTrack('Hand.position', [0, 1], [1, y, 0, 1, y, 0])])

test('skinning and world-space attachment follow a crossfade from named clip to supplied action', () => {
  const { model, skin } = skeleton()
  const low = frameAt('AtRest', 1),
    high = frameAt('Reach', 3)
  const mixer = new T.AnimationMixer(model)
  const action = mixer.clipAction(high)
  const release = vi.fn(() => {
    skin.skeleton.dispose()
    skin.geometry.dispose()
    skin.material.dispose()
  })
  const rig = createCharacterRig({
    model,
    clips: [low],
    actions: { idle: 'AtRest', climb: action },
    fadeSeconds: 0.2,
    attachments: { grip: 'Hand' },
    release,
  })
  const actor = state()
  const point = new T.Vector3()
  rig.update(actor, 0)
  expect(rig.attachment('grip', point).y).toBeCloseTo(1)
  actor.mode = 'climb'
  actor.time = 0.1
  rig.update(actor, 0.1)
  expect(action.getEffectiveWeight()).toBeCloseTo(0.5)
  expect(rig.attachment('grip', point).y).toBeCloseTo(2)
  expect(point.x).toBeCloseTo(3)
  expect(point.z).toBeCloseTo(1)
  rig.root.updateMatrixWorld(true)
  const vertex = skin.applyBoneTransform(0, new T.Vector3())
  expect(vertex.y).toBeCloseTo(2)
  actor.time = 0.2
  rig.update(actor, 0.1)
  expect(rig.attachment('grip', point).y).toBeCloseTo(3)
  actor.mode = 'fall'
  actor.time = 0.5
  rig.update(actor, 0.3)
  expect(rig.attachment('grip', point).y).toBeCloseTo(1)
  rig.dispose()
  rig.dispose()
  expect(mixer.existingAction(high)).toBeNull()
  expect(release).toHaveBeenCalledOnce()
  expect(() => rig.update(actor, 0.1)).toThrow('disposed')
})

test('in-place removes root drift while visual movement stays local to the mesh', () => {
  for (const rootMotion of ['in-place', 'visual'] as const) {
    const { model, hip } = skeleton()
    const actor = state()
    const original = structuredClone(actor)
    hip.position.set(2, 0, 0)
    const walk = new T.AnimationClip('RootTravel', 1, [
      new T.VectorKeyframeTrack('Pelvis.position', [0, 1], [2, 0, 0, 6, 0, 0]),
      new T.NumberKeyframeTrack('Pelvis.rotation[y]', [0, 1], [0, 2]),
    ])
    const rig = createCharacterRig({ model, rootMotion, motionRoot: hip, actions: { idle: walk } })
    rig.update(actor, 0.5)
    expect(hip.position.x).toBeCloseTo(rootMotion === 'visual' ? 4 : 2)
    expect(hip.rotation.y).toBeCloseTo(rootMotion === 'visual' ? 1 : 0)
    expect(rig.root.position.x).toBeCloseTo(actor.position.x)
    expect(actor).toEqual(original)
    rig.dispose()
  }
})

test('invalid references and mixed ownership fail before mounting', () => {
  const { model } = skeleton()
  expect(() => createCharacterRig({ model, attachments: { hand: 'Unknown' } })).toThrow(
    'Missing attachment',
  )
  expect(() => createCharacterRig({ model, attachments: { hand: new T.Bone() } })).toThrow('must belong')
  expect(() => createCharacterRig({ model, actions: { swing: 'unknown' } })).toThrow('Missing animation')
  expect(() => createCharacterRig({ model, mixer: new T.AnimationMixer(new T.Group()) })).toThrow(
    'Mixer root',
  )
  const action = new T.AnimationMixer(new T.Group()).clipAction(frameAt('Other', 1))
  expect(() => createCharacterRig({ model, actions: { idle: action } })).toThrow('share')
  expect(model.parent).toBeNull()
})

test('an active grappling hook, controller time and scene ownership survive a live rig swap', async () => {
  const scene = new T.Scene()
  const first = createBody('explorer')
  const view = createCharacterView(scene, first)
  const actor = await createController(course('rope-swing'), {}, [createRopeSwing()])
  actor.animate(view.update)
  const grip = new T.Vector3()
  try {
    actor.advance(0.2, { grapple: true })
    const snapshot = structuredClone(actor.state)
    expect(snapshot.mode).toBe('swing')
    const oldHand = view.attachment('grip', grip).clone()
    const next = createBody('capsule')
    view.swap(next, actor.state)
    expect(actor.state).toEqual(snapshot)
    expect(scene.children).toEqual([next.root])
    expect(first.root.parent).toBeNull()
    expect(view.attachment('grip', grip).distanceTo(oldHand)).toBeGreaterThan(0.01)
    expect(next.root.getObjectByName('Grip')).toBeInstanceOf(T.Bone)
    actor.advance(0.2, { grapple: true })
    expect(actor.state.time).toBeCloseTo(0.4)
    expect(actor.state.anchor).toEqual(snapshot.anchor)
    expect(actor.state.position.z).toBeLessThan(snapshot.position.z)
    expect(next.root.position.toArray()).toEqual(Object.values(actor.state.position))
  } finally {
    actor.dispose()
    view.dispose()
    expect(scene.children).toHaveLength(0)
  }
})
