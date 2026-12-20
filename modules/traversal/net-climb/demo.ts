import * as T from 'three'
import type { Mount } from '../../../apps/playground/types'
import { createNetClimb } from './index'
import { stage } from '../rope-climb/demo/stage'
import { iron, paint, rim, rubber, sun, rod } from '../rope-climb/demo/outpost'

const grid = { columns: 18, rows: 22, spacing: 0.32 }
const start = { column: 8, row: 6 }
const { columns, rows, spacing } = grid,
  half = columns * spacing * 0.5,
  top = rows * spacing

const mount: Mount = (ctx) =>
  stage(
    ctx,
    {
      jump: 'Hop',
      sprint: 'Fast',
      label: 'Play climb',
      title: 'Climb sideways, descend and hop before pulling up to the roof. Move to take over.',
    },
    ({ build, actor, camera, readout, pad, mobile }) => {
      const climb = createNetClimb(grid, start, ctx.config['net-climb'])
      const { state } = climb
      const { box, add } = build
      // Deep service gate with a raised safety frame, alternating courses of
      // knotted rope and high-contrast guide stripes along the two centre bays.
      box(rubber, 0, top / 2 - 1, -0.98, half * 2 + 0.85, top + 2, 1.25)
      for (let i = 0; i < 6; i++) {
        const x = -half + spacing * 3 * (i + 0.5)
        box(i % 2 ? '#194957' : '#184653', x, top / 2, -0.31, spacing * 3 - 0.046, top, 0.11)
        for (let j = 1; j < rows; j += 6)
          box('#225264', x, j * spacing, -0.238, spacing * 3 - 0.18, 0.025, 0.023)
      }
      for (const s of [-1, 1]) {
        const x = s * (half + 0.18)
        box(iron, x, top / 2 - 1, -0.11, 0.46, top + 2.1, 0.53)
        box(sun, x, top / 2, 0.162, 0.124, top, 0.04)
        box(rim, x + s * 0.17, top / 2, 0.164, 0.064, top, 0.055)
        for (let j = 0; j <= rows; j += 2) {
          box(j % 4 === 0 ? paint : rubber, x, j * spacing, 0.19, 0.3, 0.105, 0.068)
          box(iron, x + s * 0.141, j * spacing, 0.203, 0.05, 0.056, 0.069)
        }
        box(iron, x, top + 0.55, -1.5, 0.12, 1.1, 0.12)
        box(rim, x, top + 0.95, -0.74, 0.08, 0.08, 1.7)
        box(rim, x, top + 0.48, -0.74, 0.08, 0.08, 1.7)
        box(iron, x, top + 0.6, 0, 0.14, 1.23, 0.14)
        box('#ff5a26', x, top + 1.27, 0, 0.186, 0.205, 0.186)
        box('#fff9bf', x, top + 1.33, 0, 0.19, 0.086, 0.19)
        box(rim, x, top / 2, -1.38, 1.3, top + 1.25, 0.73)
        for (let y = 1; y < top; y += 1.24)
          rod(build, sun, x + s * 0.48, y - 0.59, x + s * 0.3, y + 0.39, -0.24, 0.098)
      }
      box(iron, 0, -0.28, 0, half * 2 + 2, 0.52, 4.5)
      for (let i = 0; i < 23; i++)
        box(i % 2 ? '#d8945d' : '#c58152', 0, -0.063, -1.87 + i * 0.173, half * 2 + 1.05, 0.12, 0.162)
      box(rim, 0, top - 0.12, -0.75, half * 2 + 1.1, 0.22, 1.64)
      box(sun, 0, top - 0.048, 0.028, half * 2 + 0.8, 0.1, 0.1)
      box(sun, 0, top + 1, -1.5, half * 2 + 0.33, 0.095, 0.095)
      for (let i = 0; i <= columns; i++) {
        const x = i * spacing - half
        const stripe = i % 6 === 0 || i === 9
        add(
          new T.CylinderGeometry(1, 1, 1, 8),
          stripe ? '#fba02e' : '#d9c490',
          x,
          top / 2,
          -0.015,
          0.022,
          top,
          0.022,
        )
        for (let j = 0; j < rows; j++) {
          const y = j * spacing
          if (!i)
            add(
              new T.CylinderGeometry(1, 1, 1, 8),
              '#ffe6b7',
              0,
              y,
              0.015,
              0.023,
              half * 2,
              0.023,
              0,
              0,
              Math.PI / 2,
            )
          box(
            stripe ? '#ff7416' : '#bc9159',
            x,
            y,
            0.018,
            0.079,
            0.073,
            0.065,
            0,
            0,
            (j + i) % 2 ? 0.55 : -0.55,
          )
          if (stripe && j % 3 === 0) box('#ffe8ae', x, y, 0.054, 0.063, 0.031, 0.021)
        }
      }
      const local = new T.Vector3()
      const gaze = new T.Vector3()
      const direction = new T.Vector3()
      const view = new T.Vector3()
      const { root } = actor
      const step = 1 / 120
      function run(tick: number) {
        const seconds = tick * step
        const x = seconds < 1.1 ? 1 : seconds < 2.2 ? 0 : seconds < 3.6 ? -1 : 0
        const up = seconds < 1.1 ? 1 : seconds < 2.2 ? -1 : 1
        climb.advance(step, { x, up, fast: seconds > 3.7, hop: tick === 499 })
        return state.mode !== 'deck' && seconds < 19
      }
      if (ctx.capture) for (let i = 0; i < 41; i++) run(i)
      function aim() {
        const p = state.position
        gaze.set(p.x - half, p.y + 0.31, Math.max(p.z, 0))
      }
      aim()
      view.copy(gaze)
      return {
        reset() {
          climb.reset()
          aim()
          view.copy(gaze)
        },
        configure(c) {
          climb.configure(c['net-climb'])
        },
        step(seconds, { x, z, jump, sprint }) {
          climb.advance(seconds, { x, up: -z, hop: jump, fast: sprint })
        },
        run,
        draw(dt) {
          const p = state.position
          root.position.set(p.x - half, p.y, p.z)
          const tip = (contact: T.Vector3Like) => local.copy(contact).sub(p).clone()
          const { leftHand, rightHand, leftFoot, rightFoot } = state.contacts
          actor.pose(
            {
              leftHand: tip(leftHand),
              rightHand: tip(rightHand),
              leftFoot: tip(leftFoot),
              rightFoot: tip(rightFoot),
            },
            state.lean,
            0.13,
          )
          aim()
          view.lerp(gaze, 1 - Math.exp(-dt * 11))
          const angle = T.MathUtils.clamp((ctx.capture ? 0.71 : 0.34) - pad.yaw, -1.15, 1.15)
          const pitch = T.MathUtils.clamp((ctx.capture ? 0.22 : 0.08) + pad.pitch, -0.65, 0.94)
          direction.set(
            Math.sin(angle) * Math.cos(pitch),
            Math.sin(pitch),
            Math.cos(angle) * Math.cos(pitch),
          )
          camera.position
            .copy(view)
            .addScaledVector(direction, ctx.capture ? 2.88 : Math.max(4.4, 2.84 / camera.aspect))
          camera.lookAt(view)
          const deck = state.mode === 'deck'
          const title = deck
            ? 'Top deck'
            : (state.mode === 'mantle' ? 'Over the edge' : 'Cargo net') + '  ·  ' + p.y.toFixed(1) + ' m'
          readout(
            title,
            deck
              ? 'Down to return'
              : mobile.matches
                ? 'Stick to climb · Hop two knots'
                : 'WASD climb · Shift fast · Space hop',
          )
        },
        stats: () => ({
          mode: state.mode,
          row: state.row,
          column: state.column,
          steps: state.steps,
          holds: Object.values(state.contacts).filter((hold) => hold.planted).length,
          x: +state.position.x.toFixed(2),
          y: +state.position.y.toFixed(2),
        }),
        dispose: climb.dispose,
      }
    },
  )
export default mount
