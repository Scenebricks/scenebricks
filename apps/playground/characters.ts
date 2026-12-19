import * as T from 'three'
import { createCharacterRig, type CharacterRig, type Mode } from '../../packages/core'
import { disposeScene, explorer } from './art'

export type CharacterId = 'explorer' | 'capsule'

/** Lightweight articulated reference body. Rigid primitives follow actual Three.js bones. */
function capsuleRig(): CharacterRig<'grip'> {
  const model = new T.Group()
  function joint(parent: T.Object3D, name: string, x: number, y: number, z = 0) {
    const bone = new T.Bone()
    bone.name = name
    bone.position.set(x, y, z)
    parent.add(bone)
    return bone
  }
  const dark = '#132956',
    cyan = '#16ded3',
    orange = '#ff8627',
    white = '#f7ffff'
  function piece(parent: T.Bone, color: string, radius: number, length: number, y: number, z = 0) {
    const mesh = new T.Mesh(
      new T.CapsuleGeometry(radius, length, 5, 14),
      new T.MeshStandardMaterial({ color, roughness: 0.45 }),
    )
    mesh.castShadow = mesh.receiveShadow = true
    mesh.position.set(0, y, z)
    parent.add(mesh)
    return mesh
  }
  const hips = joint(model, 'Hips', 0, 0.815)
  const head = joint(hips, 'Head', 0, 0.73, -0.02)
  piece(hips, cyan, 0.222, 0.22, 0.25)
  piece(hips, dark, 0.194, 0.035, 0.062)
  piece(hips, white, 0.069, 0.13, 0.34, 0.181)
  piece(head, white, 0.197, 0.077, 0)
  const visor = piece(head, dark, 0.101, 0.16, 0.014, -0.127)
  visor.rotation.z = Math.PI / 2
  piece(head, orange, 0.033, 0.065, 0.012, 0.189).rotation.z = Math.PI / 2
  for (const side of [-1, 1]) {
    const leg = joint(hips, 'Leg' + side, side * 0.119, 0)
    const shin = joint(leg, 'Shin' + side, 0, -0.36)
    const arm = joint(hips, 'Arm' + side, side * 0.295, 0.438)
    const elbow = joint(arm, 'Elbow' + side, 0, -0.3)
    piece(leg, dark, 0.096, 0.205, -0.182)
    piece(shin, white, 0.093, 0.23, -0.176)
    piece(shin, dark, 0.085, 0.122, -0.37, -0.048).rotation.x = Math.PI / 2
    piece(arm, cyan, 0.088, 0.19, -0.144)
    piece(elbow, dark, 0.071, 0.17, -0.12)
    piece(elbow, orange, 0.09, 0.035, -0.267)
    if (side === 1) joint(elbow, 'Grip', 0, -0.267)
  }
  // Local channels are authored in place. The controller owns translation and yaw.
  function clip(mode: Mode, duration: number, amplitude = 0) {
    const swim = mode === 'swim' || mode === 'dive',
      climb = mode === 'climb' || mode === 'ledge'
    const swing = mode === 'swing',
      air = mode === 'jump' || mode === 'fall'
    const tracks: T.NumberKeyframeTrack[] = []
    function track(name: string, value: (phase: number) => number, property = 'rotation[x]') {
      const phases = Array.from({ length: 13 }, (_, i) => i / 12)
      tracks.push(
        new T.NumberKeyframeTrack(
          name + '.' + property,
          phases.map((t) => t * duration),
          phases.map((t) => value(t * Math.PI * 2)),
        ),
      )
    }
    track(
      'Hips',
      (t) => (swim ? 1.035 : 0.818) + (0.01 + amplitude * 0.027) * Math.sin(t * 2),
      'position[y]',
    )
    track('Hips', () => (swim ? -1.25 : swing ? 0.29 : -amplitude * 0.15))
    track('Head', () => (swim ? 1.28 : amplitude * 0.12))
    for (const side of [-1, 1]) {
      const step = (t: number) => Math.cos(t) * side * amplitude
      track('Leg' + side, (t) =>
        air ? 0.46 + 0.48 * side : swing ? 0.5 + side * 0.25 : 0.21 * amplitude + step(t) * 0.8,
      )
      track('Shin' + side, (t) =>
        air
          ? -1.2
          : swing
            ? -0.83
            : -0.12 - amplitude * 0.26 - 0.78 * Math.max(0, Math.sin(t) * side * amplitude),
      )
      track('Arm' + side, (t) =>
        climb
          ? 2.13 + step(t)
          : swing
            ? 2.88
            : air
              ? 0.2 + side * 0.75
              : swim
                ? 2.25 + step(t) * 3
                : -0.13 - step(t),
      )
      track('Arm' + side, () => side * (air ? 0.83 : swim ? 0.58 : 0.12), 'rotation[z]')
      track('Elbow' + side, () => (swing ? 0.22 : 0.29 + amplitude * 0.77))
    }
    return new T.AnimationClip(mode, duration, tracks)
  }
  const climb = clip('climb', 1, 0.69),
    swim = clip('swim', 1.2, 0.33)
  return createCharacterRig({
    model,
    attachments: { grip: 'Grip' },
    actions: {
      idle: clip('idle', 3),
      walk: clip('walk', 1, 0.45),
      run: clip('run', 0.59, 0.8),
      sprint: clip('sprint', 0.39, 1),
      jump: clip('jump', 0.75),
      fall: clip('fall', 0.75),
      climb,
      ledge: climb,
      swing: clip('swing', 1),
      swim,
      dive: swim,
    },
    fadeSeconds: 0.1,
    release: disposeScene,
  })
}

export function createBody(id: CharacterId): CharacterRig<'grip'> {
  if (id === 'capsule') return capsuleRig()
  const suit = explorer()
  return createCharacterRig({
    model: suit.root,
    attachments: { grip: suit.grip },
    pose(s, dt) {
      suit.pose(s.mode, Math.hypot(s.velocity.x, s.velocity.z), s.time, dt)
    },
    release: disposeScene,
  })
}
