import { Scene } from 'three'
import { expect, it } from 'vitest'
import { disposeScene } from '../apps/playground/art'
import { createJump, radius, target } from '../modules/movement/parachute/demo/jump'
import { createIslands } from '../modules/movement/parachute/demo/islands'
import manifest from '../modules/movement/parachute/manifest.json'
import { defaults } from '../modules/movement/parachute/index'

it('keeps manifest defaults aligned and adjusts the guide when the canopy is retuned', () => {
  for (const [key, value] of Object.entries(defaults)) {
    expect(manifest.parameters[key as keyof typeof defaults].default).toBe(value)
  }
  const scene = new Scene()
  try {
    const zone = createIslands(scene, target, radius)
    const run = createJump(zone.floorAt)
    const normal = run.demo.windowY
    for (const settings of [
      {},
      { terminalSpeed: 40, openingTime: 0.7, canopySpeed: 11.8, sinkRate: 2.5 },
      { terminalSpeed: 70, openingTime: 2.2, canopySpeed: 7, sinkRate: 4 },
    ]) {
      run.reset()
      run.configure(settings)
      if (settings.terminalSpeed === 40) expect(run.demo.windowY).toBeLessThan(normal)
      if (settings.terminalSpeed === 70) expect(run.demo.windowY).toBeGreaterThan(normal)
      run.jump(true)
      for (let i = 0; i < 500 && !run.done(); i++) run.advance(0.1)
      expect(run.state.phase).toBe('landed')
      expect(run.score()?.points).toBe(100)
    }
  } finally {
    disposeScene(scene)
  }
})
it('keeps the pull manual even inside the timing window, independent of rendering rate', () => {
  const run = createJump(() => 3)
  for (const hz of [30, 60, 144]) {
    run.jump()
    for (let i = 0; i < hz * 14; i++) run.advance(1 / hz)
    expect(run.state.phase).toBe('freefall')
    expect(run.demo.rate).toBe(0.35)
    expect(run.state.position.y).toBeCloseTo(104, 0)
    for (let i = 0; i < hz * 5; i++) run.advance(1 / hz)
    expect(run.state.phase).toBe('crash')
    expect(run.score()).toBeNull()
  }
})
