import { expect, test } from '@playwright/test'

// Standard Gamepad API indices shared by PS5 (× ○ □ △ L1 R1) and Xbox (A B X Y LB RB).
// This exercises the browser mapping, not controller discovery or native drivers.
const [ollie, exit, flip, grind, spinLeft, spinRight] = [0, 1, 2, 3, 4, 5]
const [up, left, right] = [12, 14, 15]

test('simulated standard pad combines shoulder spins and flips into, along and off a rail', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (event) => {
    if (event.type() === 'error') errors.push(event.text())
  })
  await page.setViewportSize({ width: 800, height: 520 })
  await page.clock.install()
  await page.addInitScript(() => {
    const pad = {
      mapping: 'standard',
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
    }
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] })
  })
  await page.goto('./demo.html?module=rail-grind')
  const canvas = page.locator('canvas[data-ready][data-stats]')
  await expect(canvas).toBeVisible()
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 2000)))
  const stats = async () => JSON.parse((await canvas.getAttribute('data-stats'))!)
  async function hold(frames: number, buttons: number[], x = 0, z = 0) {
    await page.evaluate(
      ({ buttons, x, z }) => {
        const pad = navigator.getGamepads()[0]!
        Object.assign(pad.axes, [x, z])
        pad.buttons.forEach((button, index) => {
          const pressed = buttons.includes(index)
          Object.assign(button, { pressed, value: Number(pressed) })
        })
      },
      { buttons, x, z },
    )
    for (let i = 0; i < frames; i++) await page.clock.fastForward(100)
  }

  // Two pushes, then tap L1 / LB twice while charging the first ollie.
  await hold(10, [], 0, -1)
  await hold(2, [ollie, spinLeft])
  await hold(1, [ollie])
  await hold(2, [ollie, spinLeft, flip])
  expect(await stats()).toMatchObject({ queuedSpin: -360, queuedFlip: 'Kickflip', spins: 0, flips: 0 })
  await hold(1, [spinLeft, flip, grind, up, right], -1)
  expect(await stats()).toMatchObject({
    spin: -360,
    flip: 'Kickflip',
    trick: 'Boardslide',
    noseSide: 'Right',
  })
  await hold(7, [spinLeft, flip])
  expect(await stats()).toMatchObject({
    phase: 'grind',
    combo: 1,
    landedSpin: -360,
    landedFlip: 'Kickflip',
    queuedSpin: null,
    queuedFlip: null,
    switched: false,
    spins: 1,
    flips: 1,
  })

  // Select left with the D-pad over a stick pointing right. R1 / RB turns the rider independently.
  await hold(1, [])
  await hold(1, [spinRight, flip, grind, left], 1)
  expect(await stats()).toMatchObject({ queuedSpin: 180, queuedFlip: 'Heelflip', queued: 'Noseslide' })
  await hold(1, [spinRight, flip, ollie])
  await hold(7, [spinRight, flip])
  expect(await stats()).toMatchObject({
    phase: 'grind',
    trick: 'Noseslide',
    combo: 2,
    landedSpin: 180,
    landedFlip: 'Heelflip',
    switched: true,
    spins: 2,
    flips: 2,
  })

  // Keep both actions held through the exit. The opposite 180 returns to the original stance.
  await hold(1, [])
  await hold(1, [spinLeft, flip, left], 1)
  await hold(1, [spinLeft, flip, exit])
  expect(await stats()).toMatchObject({ phase: 'ride', exit: 'pop', spin: -180, flip: 'Heelflip' })
  await hold(7, [spinLeft, flip])
  const out = await stats()
  expect(out).toMatchObject({
    grounded: true,
    bodyCount: 0,
    combo: 2,
    landedSpin: -180,
    landedFlip: 'Heelflip',
    queuedSpin: null,
    queuedFlip: null,
    switched: false,
    spins: 3,
    flips: 3,
  })
  expect(Math.abs(out.x)).toBeGreaterThan(0.4)
  expect(errors).toEqual([])
})
