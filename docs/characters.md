# Rigged characters

Open **Playground**, start the route and switch between **Explorer** and **Capsule**. Both use the same character controller. Explorer poses a hierarchy of rigid parts with a procedural callback. Capsule animates rigid meshes attached to Three.js bones with locally authored keyframes. Neither requires a network download. The visual selection has no effect on the active mechanics, exported module parameters, collision size or camera.

The optional [rig adapter](../packages/core/rig.ts) accepts a detached Three.js `Object3D`. A loaded scene can contain skinned meshes, a skeleton, morph targets and animation clips. The core adapter has no React, DOM, asset loader or physics dependency. The demo implementations live in [characters.ts](../apps/playground/characters.ts).

## Connect a character

Install `third-person` using the local CLI. In the consumer's `src` directory, provide a model with named clips and a hand bone. Replace the example names with the names in your asset. Load the model once with your application’s asset loader.

```ts
import { Vector3, type AnimationClip, type Object3D } from 'three'
import { createCharacterRig, createCharacterView } from './open-mechanics/packages/core/rig'
import type { Controller } from './open-mechanics/modules/movement/third-person'

type Body = {
  model: Object3D
  clips: AnimationClip[]
  release: (model: Object3D) => void
}

function makeRig(body: Body) {
  return createCharacterRig({
    model: body.model,
    clips: body.clips,
    actions: {
      idle: 'Idle', walk: 'Walk', run: 'Run', sprint: 'Run',
      jump: 'Takeoff', fall: 'Fall', climb: 'Climb', ledge: 'Hang',
      swing: 'Grapple', swim: 'Swim', dive: 'Dive',
    },
    fadeSeconds: 0.15,
    attachments: { grip: 'RightHand' },
    rootMotion: 'in-place',
    release: body.release,
  })
}

export function mountCharacter(scene: Object3D, actor: Controller, body: Body) {
  const view = createCharacterView(scene, makeRig(body))
  view.update(actor.state, 0)
  const unsubscribe = actor.animate(view.update)
  const stopReset = actor.on(event => {
    if (event.type === 'reset') view.update(actor.state, 0)
  })
  const hand = new Vector3()
  return {
    replace(next: Body) { view.swap(makeRig(next), actor.state) },
    ropeStart() { return view.attachment('grip', hand) },
    dispose() {
      unsubscribe()
      stopReset()
      view.dispose()
    },
  }
}
```

Call `actor.advance(seconds, input)` in the game loop. Read the grip after advancing and before rendering. Its returned vector is reused. Copy it if a later frame needs to retain the position. The rendered rope follows the animated grip while the physical tension constraint acts on the capsule.

## Animation and ownership

- **Position.** Align model feet to the local origin, use meters with +Y up and face −Z. Author calibration transforms on the model or a local parent inside it. Mount the view under an identity scene group. The adapter's outer group follows the actor’s feet and yaw.
- **Root motion.** The controller owns displacement. The default `'in-place'` policy restores the chosen motion node's initial local translation and rotation after every animation update. The default node is the model. For a clip that translates an armature's root bone, pass that bone as `motionRoot`. This also removes intentional bob or turns on that same node. Keep local pose motion on children, or bake an in-place clip before export. The `'visual'` policy retains the animated transform and can visibly separate the mesh from its collider. Neither mode applies animation deltas to physics.
- **Actions.** Map modes to clip names, `AnimationClip` objects or existing `AnimationAction` objects. Name lookup uses `clips` or the model’s own `animations`. Unmapped modes use the idle action when available. Reusing a clip across modes avoids restarting it. For one-shot actions, create an action with a dedicated mixer, set its loop and clamping options and pass the action directly. All supplied actions must share the same mixer and model root. The adapter advances this mixer exactly once per update. Avoid ticking it again in the renderer.
- **Hooks.** `pose(state, seconds)` runs after clip sampling and before root correction. Use it for procedural aiming, foot placement or other local bone corrections. A full IK solver, retargeting between unlike skeletons, ragdoll physics and animation-driven locomotion are outside the adapter. Trigger secondary effects from controller events if two actions share a mode, for example two jumps before landing.
- **Attachments.** Supply a descendant object or a unique node name. Missing names fail at creation. A grip offset can be a child of a hand bone. Attachments return world coordinates. Give every swappable rig the same named slots.
- **Ownership.** Use one model hierarchy and one mixer per actor. For independent skeleton instances, see the Three.js [SkeletonUtils source](https://github.com/mrdoob/three.js/blob/dev/examples/jsm/utils/SkeletonUtils.js). The view detaches the old root and the rig stops mixer actions, uncaches the model and calls `release` on swap or disposal. Free owned skeletons, materials, textures and geometry in that callback. Reference-count shared assets in the loader so another actor can continue using them.
- **Scope.** The movement demos use the original 1.8 m capsule and an eye-level camera tuned to this size. A taller visual body can clip under obstacles. Collider resizing, seat alignment and limb-specific contacts need separate gameplay decisions.

Three.js references cover [animation mixers](https://threejs.org/docs/pages/AnimationMixer.html), [action fades](https://threejs.org/docs/pages/AnimationAction.html), [bones](https://threejs.org/docs/pages/Bone.html) and [skinned mesh binding](https://threejs.org/docs/pages/SkinnedMesh.html).

## Assets and verification

The two preview bodies and their motions were authored directly in project code. No third-party character, texture, motion capture or animation pack ships with them. For a contributed rig, record the owner, source, license and required notices for every mesh, texture, skeleton and clip, including motion capture. Confirm the rights to redistribute each file and any modifications. Document any required credits in the module manifest and include the applicable notices. Keep assets with unclear rights out of the repository and use a procedural fixture. Follow [the contribution review](../CONTRIBUTING.md).

Run `npm test -- tests/characters.test.ts tests/movement.test.ts` to exercise a synthetic skinned vertex, bone transforms, action blending, root-motion isolation, disposal and a mid-swing swap. The Chromium suite in [gameplay.spec.ts](../tests/gameplay.spec.ts) changes characters during an input replay and checks that the actor still lands on the far bank. For a production rig, also inspect each grip, jump apex, stair, turn, swim cycle and blend on target hardware. Verify clips share the intended bind pose and check memory across repeated load, swap and disposal cycles.
