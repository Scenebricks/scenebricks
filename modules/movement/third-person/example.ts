import { PerspectiveCamera } from 'three'
import { createCamera, createInput, createScope } from '../../../packages/core/index'
import { createController } from './index'

export async function mount(
  canvas: HTMLCanvasElement,
  camera: PerspectiveCamera,
  hud?: { jump: HTMLButtonElement; stick: HTMLElement },
) {
  const level = {
    spawn: { x: 0, y: 0, z: 4 },
    boxes: [{ center: { x: 0, y: -0.5, z: 0 }, size: { x: 40, y: 1, z: 40 } }],
  }
  const scope = createScope()
  const player = scope.own(await createController(level, { runSpeed: 6 }))
  const controls = scope.own(createInput(canvas))
  if (hud) {
    controls.bindButton(hud.jump, 'jump')
    controls.bindStick(hud.stick)
  }
  const follow = createCamera(camera)
  return {
    update(seconds: number) {
      player.advance(seconds, controls.sample(seconds))
      follow.update(seconds, player.state, controls.yaw, controls.pitch, level)
      return player.state // Copy position and facing to your model.
    },
    dispose: scope.dispose,
  }
}
