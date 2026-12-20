import * as T from 'three'
import RAPIER from '@dimforge/rapier3d-compat'
import type { Mount } from '../../../apps/playground/types'
import { createRopeClimb } from './index'
import { stage } from './demo/stage'
import { iron, landing, paint, rim, rubber, sun, rod } from './demo/outpost'

const anchors = [-4.65, 0, 4.65].map((x, i) => ({ id: 'R' + (i + 1), x, y: 8.65, length: 9 }))
const spawn = { id: 'R1', radius: 7.4 }
const deck = 1.42

const mount: Mount = async (ctx) => {
  await RAPIER.init()
  const world = new RAPIER.World({ x: 0, y: -14, z: 0 })
  for (const s of [-1, 1])
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(3.25, 0.25, 2).setTranslation(s * 10.25, deck - 0.25, 0),
    )
  world.step()
  const rig = createRopeClimb(world, anchors, spawn, ctx.config['rope-climb'])
  const { state } = rig
  return stage(
    ctx,
    {
      jump: 'Leap',
      sprint: 'Drop',
      label: 'Play crossing',
      title: 'Climb, pump and leap across three ropes to the high deck. Use the stick to take over.',
    },
    ({ scene, actor, camera, pad, mobile, readout, build }) => {
      const { box, add } = build
      for (const s of [-1, 1]) {
        landing(build, s * 10.25, deck, 0, 6.5, 4)
        const x = s * 9.35
        for (const side of [-1, 1]) {
          box(iron, x + side * 0.73, 4, -1.02, 0.21, 11, 0.26)
          box(sun, x + side * 0.73, 4, -0.875, 0.062, 11, 0.048)
          for (let j = 0; j < 6; j++) {
            const y = -1.5 + j * 1.83
            rod(build, rim, x + side * 0.68, y, x - side * 0.68, y + 1.84, -1.05, 0.103)
          }
          box('#ed4b28', x + side * 0.73, 9.7, -1.02, 0.24, 0.47, 0.27)
        }
        box(sun, x, 9.36, -1.02, 2.03, 0.18, 0.44)
        box('#fb6637', s * 7.46, deck + 1.86, -1.41, 0.062, 3.76, 0.067)
        box('#3ce5b2', s * 7.97, deck + 3.29, -1.41, 1.02, 0.71, 0.076)
        box(paint, s * 7.97, deck + 3.24, -1.355, 0.125, 0.42, 0.047)
        box(paint, s * 7.97, deck + 3.24, -1.355, 0.42, 0.125, 0.047)
      }
      box(iron, 0, 9.56, 0, 20.8, 0.66, 0.82)
      box(sun, 0, 9.86, 0, 21, 0.13, 1.07)
      box(rim, 0, 9.28, 0, 21, 0.12, 1.03)
      for (let i = -10; i < 10; i++) rod(build, rim, i, 9.23, i + 0.47, 9.8, 0.44, 0.088)
      for (const { x, y } of anchors) {
        box(iron, x, y + 0.45, 0, 0.53, 0.83, 0.31)
        box('#ff692a', x, y + 0.33, 0, 0.42, 0.56, 0.49)
        add(new T.TorusGeometry(0.156, 0.044, 8, 14), rubber, x, y + 0.07, 0, 1, 1, 1)
      }
      // One cylinder batch for all line segments and their coloured bindings.
      const pieces = 36
      const cords = new T.InstancedMesh(
        new T.CylinderGeometry(1, 1, 1, 10),
        new T.MeshStandardMaterial(),
        anchors.length * pieces * 2,
      )
      cords.castShadow = cords.receiveShadow = true
      cords.frustumCulled = false
      scene.add(cords)
      const cell = new T.Object3D()
      const twine = new T.Color('#ffb034'),
        band = new T.Color('#b34718'),
        bright = new T.Color('#39ffe1'),
        cap = new T.Color('#fb5937')
      const marker = new T.Mesh(
        new T.RingGeometry(0.51, 0.53, 32),
        new T.MeshBasicMaterial({ color: '#93ffdb', depthTest: false, transparent: true }),
      )
      marker.renderOrder = 56
      marker.visible = false
      scene.add(marker)
      function ropes() {
        let index = 0
        for (const line of state.lines) {
          const current = state.rope === line.id
          let x = line.x,
            y = line.y
          const length = line.length / pieces
          for (let i = 0; i < pieces; i++) {
            const loose = current ? T.MathUtils.smoothstep(i * length - line.radius, 1, 2.8) : 0
            const angle = line.angle * (1 - loose)
            const dx = length * Math.sin(angle),
              dy = -length * Math.cos(angle)
            function write(width: number, h: number, t: number, c: T.Color) {
              cell.position.set(x + dx * t, y + dy * t, 0)
              cell.rotation.z = angle
              cell.scale.set(width, h, width)
              cell.updateMatrix()
              cords.setMatrixAt(index, cell.matrix)
              cords.setColorAt(index++, c)
            }
            write(0.041, length + 0.002, 0.5, twine)
            const knots = i % 4 === 3
            write(
              knots ? 0.057 : 0.047,
              knots ? 0.088 : 0.023,
              0.79,
              knots ? (current ? bright : cap) : band,
            )
            x += dx
            y += dy
          }
        }
        cords.instanceMatrix.needsUpdate = true
        cords.instanceColor!.needsUpdate = true
      }

      const { root } = actor
      const ahead = new T.Vector3()
      const follow = new T.Vector3(),
        target = new T.Vector3(),
        offset = new T.Vector3()
      let side = state.facing,
        autoGrab = ctx.config['rope-climb'].autoGrab === true,
        grabRadius = Number(ctx.config['rope-climb'].reach)
      let turn = 0,
        groundTime = 1,
        distance = 0.39
      function pose(dt: number) {
        const { position: p, mode, facing, climbed, velocity } = state
        side = T.MathUtils.damp(side, facing, 11, dt)
        const line = state.lines.find((l) => l.id === state.rope)
        const hanging = mode === 'rope',
          walking = mode === 'deck'
        const airborne = mode === 'air'
        const reach = T.MathUtils.smoothstep(state.airTime, 0.04, 0.33)
        const fall = T.MathUtils.smoothstep(-velocity.y, 0.1, 8)
        groundTime = walking ? groundTime + dt : 0
        const crouch = 0.18 * Math.sin(Math.PI * Math.min(groundTime * 2.8, 1))
        turn = line?.angle ?? T.MathUtils.damp(turn, 0, 15, dt)
        distance = T.MathUtils.damp(distance, hanging ? 0.39 : 0, 23, dt)
        root.rotation.set(0, -side * 1.9, turn, 'ZXY')
        ahead.set(0, -0.43 - crouch, distance).applyQuaternion(root.quaternion)
        root.position.copy(p).add(ahead)
        const stride = walking ? Math.sin(p.x * 4) * Math.min(Math.abs(velocity.x) / 2, 1) : 1
        // Move a palm up while the other stays at the same height along the cord.
        const phase = climbed / 0.66
        function grip(s: number, hand: boolean) {
          if (!hanging) {
            if (walking)
              return hand
                ? { x: s * (0.34 + crouch), y: 0.09 + crouch, z: stride * s * 0.29 }
                : { x: s * 0.119, y: -0.8 + crouch, z: -stride * s * 0.29 }
            if (hand)
              return {
                x: s * (0.17 + 0.19 * reach),
                y: s < 0 ? 0.73 - 0.24 * reach : 0.71 + 0.08 * reach - 0.2 * fall,
                z: s < 0 ? -0.31 + 0.73 * reach : -0.39 - 0.12 * reach,
              }
            const tuck = 0.21 * Math.sin(Math.PI * reach)
            return {
              x: s * 0.15,
              y: (s < 0 ? -0.53 : -0.65) + tuck - 0.097 * fall,
              z: (s < 0 ? 0.49 : -0.42) * (1 - 0.66 * fall),
            }
          }
          const t = T.MathUtils.euclideanModulo(phase + (s < 0 === hand ? 0.5 : 0), 1)
          const move = T.MathUtils.smoothstep(t, 0.5, 1)
          const up = (move - t + 0.25) * 0.66
          const reachOut = 0.118 * Math.sin(Math.PI * move)
          if (hand) return { x: s * (0.025 + reachOut), y: 0.68 + up, z: -distance + reachOut }
          return {
            x: s * (0.088 + reachOut * 0.42),
            y: -0.591 + up * 0.6,
            z: -distance + reachOut * 0.6,
          }
        }
        actor.pose(
          {
            leftHand: grip(-1, true),
            rightHand: grip(1, true),
            leftFoot: grip(-1, false),
            rightFoot: grip(1, false),
          },
          hanging ? 0.06 * Math.sin(phase * Math.PI * 2) : 0,
          hanging ? 0.26 : airborne ? -0.08 - 0.39 * fall : -0.21,
        )
        marker.position.copy(p)
        marker.scale.setScalar(grabRadius / 0.52)
      }
      function run(i: number) {
        const leap = i === 174 || i === 258 || i === 432
        rig.advance(1 / 120, {
          climb: i < 78 ? 1 : i >= 328 && i < 387 ? -1 : 0,
          swing: i >= 88 && i < 174 ? 1 : 0,
          jump: leap || (!autoGrab && state.mode === 'air' && i % 4 === 1),
        })
        return i < 740 && state.mode !== 'deck' && state.position.y > -3
      }
      if (ctx.capture) for (let i = 0; i < 166; i++) run(i)
      function aim() {
        const { x, y } = state.position
        target.set(
          x + (ctx.capture ? 0.56 : state.mode === 'deck' ? 0 : 1.14 * side),
          y + (ctx.capture ? -0.22 : 0.06),
          0,
        )
      }
      aim()
      follow.copy(target)
      function reset() {
        rig.reset()
        distance = 0.39
        turn = 0
        side = 1
        aim()
        follow.copy(target)
      }
      return {
        reset,
        run,
        step(dt, { x, z, jump, sprint }) {
          rig.advance(dt, { swing: x, climb: -z, jump, drop: sprint })
          if (state.position.y < -3.4 || Math.abs(state.position.x) > 16) reset()
        },
        configure(c) {
          rig.configure(c['rope-climb'])
          autoGrab = c['rope-climb'].autoGrab === true
          grabRadius = Number(c['rope-climb'].reach)
        },
        debug(v) {
          marker.visible = v
        },
        draw(dt) {
          ropes()
          pose(dt)
          aim()
          follow.lerp(target, 1 - Math.exp(-dt * 11))
          const yaw = T.MathUtils.clamp((ctx.capture ? -0.18 : -0.19) - pad.yaw, -1.16, 1.16)
          const pitch = T.MathUtils.clamp((ctx.capture ? 0.08 : 0.145) + pad.pitch, -0.62, 0.81)
          offset.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
          camera.position
            .copy(follow)
            .addScaledVector(offset, ctx.capture ? 3.19 : Math.max(6.26, 9.6 / camera.aspect))
          camera.lookAt(follow)
          const { mode, rope } = state
          const title =
            mode === 'rope'
              ? 'Rope ' + rope!.slice(1) + ' / 3   ·   ' + (state.position.y + 3.5).toFixed(1) + ' m'
              : mode === 'deck'
                ? 'On deck'
                : 'In flight'
          const help =
            mode === 'deck'
              ? 'Leap back toward the ropes'
              : mode === 'air'
                ? autoGrab
                  ? 'Auto grab'
                  : mobile.matches
                    ? 'Tap Leap to grab'
                    : 'Space to grab'
                : mobile.matches
                  ? '↑ ↓ climb · ← → swing · Leap'
                  : 'W/S climb · A/D swing · Space leap'
          readout(title, help)
        },
        stats: () => ({
          mode: state.mode,
          rope: state.rope,
          transfers: state.transfers,
          climbed: +state.climbed.toFixed(2),
          x: +state.position.x.toFixed(2),
          y: +state.position.y.toFixed(2),
          vx: +state.velocity.x.toFixed(2),
          vy: +state.velocity.y.toFixed(2),
        }),
        dispose() {
          rig.dispose()
          world.free()
        },
      }
    },
  )
}
export default mount
