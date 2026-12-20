import { createNetClimb } from './index'

const net = createNetClimb({ columns: 18, rows: 22, spacing: 0.32 }, { column: 8, row: 6 })
for (let tick = 0; tick < 600; tick++) {
  const state = net.advance(1 / 120, { x: tick < 120 ? 1 : 0, up: 1, fast: true, hop: tick === 175 })
  // Place the pelvis and four end effectors in the wall's local frame.
  // Inspect each contact.planted before playing an attachment sound.
  if (tick === 599) console.log(state.mode, state.position, state.contacts)
}
net.dispose()
