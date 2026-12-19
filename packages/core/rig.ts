import {
  AnimationAction,
  AnimationMixer,
  Group,
  type AnimationClip,
  type Object3D,
  type Vector3,
} from 'three'
import { finite, type Mode, type State, type Vec } from './runtime'

export type RigState = Readonly<
  Omit<State, 'position' | 'velocity' | 'anchor'> & {
    position: Readonly<Vec>
    velocity: Readonly<Vec>
    anchor?: Readonly<Vec>
  }
>

export interface RigOptions<Slot extends string = string> {
  /** A detached scene or model. Keep unit, axis and origin corrections local to it. */
  model: Object3D
  /** A supplied mixer is dedicated to this model and released with the rig. */
  mixer?: AnimationMixer
  clips?: readonly AnimationClip[]
  actions?: Partial<Record<Mode, string | AnimationClip | AnimationAction>>
  fadeSeconds?: number
  attachments?: Record<Slot, string | Object3D>
  /** In-place restores the local position and rotation of motionRoot each tick. */
  rootMotion?: 'in-place' | 'visual'
  motionRoot?: Object3D
  /** Runs after the mixer, before root motion correction. */
  pose?: (state: RigState, seconds: number) => void
  /** Explicit ownership of meshes, skeletons, textures and application resources. */
  release?: (model: Object3D) => void
}

export interface CharacterRig<Slot extends string = string> {
  readonly root: Group
  update(state: RigState, seconds: number): void
  attachment(slot: Slot, target: Vector3): Vector3
  dispose(): void
}

function member(model: Object3D, node: Object3D, label: string) {
  for (let p: Object3D | null = node; p; p = p.parent) if (p === model) return node
  throw new Error(label + ' must belong to the character model')
}

/** Translate simulation state into a visual pose. Never writes the controller or collider. */
export function createCharacterRig<Slot extends string = string>(
  options: RigOptions<Slot>,
): CharacterRig<Slot> {
  const {
    model,
    clips = model.animations,
    fadeSeconds = 0.16,
    motionRoot = model,
    rootMotion = 'in-place',
  } = options
  if (model.parent) throw new Error('Pass a detached character model')
  if (finite(fadeSeconds, 'fadeSeconds') < 0)
    throw new RangeError('Expected a non-negative fade duration')
  member(model, motionRoot, 'Motion root')
  const restPosition = motionRoot.position.clone(),
    restRotation = motionRoot.quaternion.clone()
  const nodes = new Map<string, Object3D>()
  for (const [slot, reference] of Object.entries<string | Object3D>(options.attachments ?? {})) {
    const node = typeof reference === 'string' ? model.getObjectByName(reference) : reference
    if (!node) throw new Error('Missing attachment ' + slot + ' on character')
    nodes.set(slot, member(model, node, slot))
  }

  // Resolve names and check ownership before modifying the user's hierarchy.
  const sources = new Map<Mode, AnimationClip | AnimationAction>()
  let mixer = options.mixer
  for (const [key, value] of Object.entries(options.actions ?? {})) {
    const source = typeof value === 'string' ? clips.find((c) => c.name === value) : value
    if (!source) throw new Error('Missing animation for ' + key)
    if (source instanceof AnimationAction) {
      mixer ??= source.getMixer()
      if (source.getMixer() !== mixer || source.getRoot() !== model)
        throw new Error('All actions must share the model and mixer')
    }
    sources.set(key as Mode, source)
  }
  if (mixer && mixer.getRoot() !== model) throw new Error('Mixer root must be the character model')
  if (sources.size) mixer ??= new AnimationMixer(model)
  const actions = new Map<Mode, AnimationAction>()
  for (const [mode, source] of sources) {
    actions.set(mode, source instanceof AnimationAction ? source : mixer!.clipAction(source))
  }
  const root = new Group()
  root.add(model)
  let previous: AnimationAction | undefined,
    lastTime = -Infinity,
    disposed = false
  return {
    root,
    update(state, seconds) {
      if (disposed) throw new Error('Character rig disposed')
      if (finite(seconds, 'seconds') < 0) throw new RangeError('Expected non-negative animation time')
      root.position.copy(state.position)
      root.rotation.y = state.facing
      if (state.time < lastTime) {
        mixer?.stopAllAction()
        previous = undefined
      }
      lastTime = state.time
      const action = actions.get(state.mode) ?? actions.get('idle')
      if (previous !== action) {
        action?.reset().setEffectiveWeight(1).play()
        if (previous && action && fadeSeconds > 0) action.crossFadeFrom(previous, fadeSeconds, false)
        else previous?.stop()
        previous = action
      }
      mixer?.update(seconds)
      options.pose?.(state, seconds)
      if (rootMotion === 'in-place') {
        motionRoot.position.copy(restPosition)
        motionRoot.quaternion.copy(restRotation)
      }
    },
    attachment(slot, target) {
      if (disposed) throw new Error('Character rig disposed')
      const node = nodes.get(slot)
      if (!node) throw new Error('Unknown attachment ' + slot)
      return node.getWorldPosition(target)
    },
    dispose() {
      if (disposed) return
      disposed = true
      root.removeFromParent()
      mixer?.stopAllAction()
      mixer?.uncacheRoot(model)
      root.remove(model)
      options.release?.(model)
    },
  }
}

/** Own a replaceable render-only rig. Swaps leave all simulation and camera state intact. */
export function createCharacterView<Slot extends string>(parent: Object3D, initial: CharacterRig<Slot>) {
  let current = initial,
    disposed = false
  parent.add(current.root)
  return {
    update(state: RigState, seconds: number) {
      current.update(state, seconds)
    },
    attachment(slot: Slot, target: Vector3) {
      return current.attachment(slot, target)
    },
    swap(next: CharacterRig<Slot>, state: RigState) {
      if (disposed) throw new Error('Character view disposed')
      if (next === current) return
      next.update(state, 0)
      const previous = current
      parent.add(next.root)
      current = next
      previous.dispose()
    },
    dispose() {
      if (disposed) return
      disposed = true
      current.dispose()
    },
  }
}
