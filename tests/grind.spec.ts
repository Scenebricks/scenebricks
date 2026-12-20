import { expect, test, type Page } from '@playwright/test'

async function openGrind(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  page.on('response', (response) => {
    if (response.status() >= 400) errors.push(response.url())
  })
  await page.goto('./#/module/rail-grind')
  const demo = page.frameLocator('iframe')
  const canvas = demo.locator('canvas[data-ready][data-stats]')
  await expect(canvas).toBeVisible()
  const stats = async () => JSON.parse((await canvas.getAttribute('data-stats'))!)
  const initial = await stats()
  expect(initial).toMatchObject({ phase: 'ride', replay: 'idle', distance: 0, bodyCount: 0 })
  const play = page.getByRole('button', { name: 'Play grind', exact: true })
  // Catch the beginning of the grind so the player can intervene before the end.
  const onRail = () =>
    expect.poll(stats, { timeout: 30_000, intervals: [75] }).toMatchObject({
      phase: 'grind',
      railId: expect.any(String),
      replay: 'running',
      bodyCount: 0,
    })
  return { demo, play, stats, onRail, initial, errors }
}

test('rides the rail to the end, then hands control to the player for a balance fall', async ({
  page,
}) => {
  test.setTimeout(90_000)
  const { demo, play, stats, onRail, initial, errors } = await openGrind(page)
  const meter = demo.getByRole('meter', { name: 'Balance' })
  await play.click()
  await onRail()
  const entry = await stats()
  expect(entry).toMatchObject({ trick: 'Noseslide', difficulty: 'Normal', noseSide: 'Right' })
  expect(entry.y).toBeGreaterThan(initial.y)
  expect(entry.speed).toBeGreaterThan(0)
  await expect(meter).toBeVisible()
  await expect(meter).toHaveAttribute('aria-valuenow', /^-?\d+$/)
  const box = (await meter.boundingBox())!
  expect(box.height).toBeGreaterThan(box.width)
  await expect(demo.getByText('Too high')).toBeVisible()
  await expect.poll(stats, { timeout: 30_000 }).toMatchObject({
    replay: 'done',
    phase: 'ride',
    exit: 'end',
    bodyCount: 0,
  })
  const end = await stats()
  await expect(meter).toBeHidden()
  expect(end.distance).toBeGreaterThan(entry.distance + 1)
  expect(end.z).toBeLessThan(entry.z - 1)

  await play.click()
  await onRail()
  await page.keyboard.down('d')
  try {
    await expect.poll(stats, { intervals: [75] }).toMatchObject({
      replay: 'idle',
      phase: 'bail',
      exit: 'balance',
      fallPhase: expect.stringMatching(/^(brace|fall|down)$/),
    })
    expect((await stats()).bodyCount).toBeGreaterThan(1)
  } finally {
    await page.keyboard.up('d')
  }
  await expect.poll(stats, { timeout: 25_000 }).toMatchObject({
    phase: 'ride',
    fallPhase: 'ride',
    bodyCount: 0,
    colliders: initial.colliders,
  })
  await expect(demo.getByRole('button', { name: 'Try again' })).toHaveCount(0)
  await page.keyboard.down('w')
  try {
    await expect.poll(async () => (await stats()).speed).toBeGreaterThan(0.5)
    expect((await stats()).exit).toBe('balance')
  } finally {
    await page.keyboard.up('w')
  }
  expect(errors).toEqual([])
})

// Step the game clock between inputs. A software renderer can spend much of
// the short second slide resolving locators while wall time keeps running.
async function pauseGame(page: Page) {
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 2000)))
  return async (n: number) => {
    for (let i = 0; i < n; i++) await page.clock.fastForward(100)
  }
}

test('manual Grind selects a side in the air, then changes to 50-50 in one run', async ({ page }) => {
  await page.setViewportSize({ width: 968, height: 780 })
  await page.clock.install()
  const { demo, stats, errors } = await openGrind(page)
  await page.getByRole('checkbox', { name: 'Auto catch' }).uncheck()
  const frames = await pauseGame(page)
  await demo.getByRole('button', { name: 'Ride rail' }).click()
  await frames(20)
  await page.keyboard.down('ArrowLeft')
  await page.keyboard.press('g')
  await page.keyboard.up('ArrowLeft')
  await frames(1)
  expect(await stats()).toMatchObject({
    autoCatch: false,
    armed: true,
    trick: 'Noseslide',
    noseSide: 'Left',
  })
  await frames(5)
  expect(await stats()).toMatchObject({ phase: 'grind', trick: 'Noseslide', noseSide: 'Left' })
  await page.keyboard.down('Space')
  await frames(3)
  await page.keyboard.up('Space')
  await frames(2)
  await page.keyboard.press('g')
  await frames(6)
  expect(await stats()).toMatchObject({ phase: 'grind', trick: '50-50', armed: false })
  await expect(demo.getByRole('meter')).toBeVisible()
  expect(errors).toEqual([])
})

test('practice hands over on contact, accepts a neutral hop and keeps Easy on the rail', async ({
  page,
}) => {
  await page.setViewportSize({ width: 968, height: 780 })
  await page.clock.install()
  const { demo, stats, errors } = await openGrind(page)
  await page.getByLabel('Nose points').selectOption('Left')
  await page.getByLabel('Difficulty', { exact: true }).selectOption('Easy')
  const frames = await pauseGame(page)
  await demo.getByRole('button', { name: 'Ride rail' }).click()
  const attached = {
    phase: 'grind',
    railId: 'pier',
    replay: 'idle',
    difficulty: 'Easy',
    noseSide: 'Left',
    bodyCount: 0,
  }
  await frames(26)
  expect(await stats()).toMatchObject(attached)
  await page.keyboard.down('Space')
  await frames(3)
  await expect(demo.getByText('Release to regrind')).toBeVisible()
  await page.keyboard.up('Space')
  await frames(1)
  expect(await stats()).toMatchObject({ phase: 'ride', exit: 'pop' })
  await frames(7)
  expect(await stats()).toMatchObject(attached)
  const meter = demo.getByRole('meter', { name: 'Balance' })
  const view = (await page.locator('iframe').boundingBox())!
  expect((await meter.boundingBox())!.x).toBeGreaterThan(view.x + view.width / 2)
  await page.keyboard.down('a')
  try {
    // The nose points left. Left steering raises the tail.
    await frames(5)
    expect(Number(await meter.getAttribute('aria-valuenow'))).toBeGreaterThan(15)
    await frames(46)
    expect(await stats()).toMatchObject({ phase: 'ride', exit: 'end', bodyCount: 0 })
  } finally {
    await page.keyboard.up('a')
  }
  expect(errors).toEqual([])
})

test('starts a tailslide from the grid, queues a boardslide and taps to regrind while balancing', async ({
  page,
}) => {
  await page.setViewportSize({ width: 968, height: 780 })
  await page.clock.install()
  const { demo, stats, errors } = await openGrind(page)
  const frames = await pauseGame(page)
  await demo.getByRole('button', { name: 'Tricks', exact: true }).click()
  await demo.getByRole('button', { name: 'Start Tailslide Right' }).click()
  await frames(29)
  expect(await stats()).toMatchObject({ phase: 'grind', trick: 'Tailslide', combo: 1 })
  const meter = demo.getByRole('meter')
  const vertical = (await meter.boundingBox())!
  expect(vertical.height).toBeGreaterThan(vertical.width)
  await page.keyboard.press('ArrowUp+ArrowLeft+g')
  await frames(1)
  await expect(demo.getByText(/Next · Boardslide/)).toBeVisible()
  await page.keyboard.down('a')
  await page.keyboard.press('Space')
  await frames(2)
  await page.keyboard.up('a')
  expect(await stats()).toMatchObject({ phase: 'ride', armed: true, x: 0 })
  await frames(7)
  expect(await stats()).toMatchObject({
    phase: 'grind',
    trick: 'Boardslide',
    noseSide: 'Left',
    combo: 2,
    railId: 'pier',
    x: 0,
  })
  const horizontal = (await meter.boundingBox())!
  expect(horizontal.width).toBeGreaterThan(horizontal.height)
  await page.keyboard.press('ArrowDown+g')
  await frames(1)
  await page.keyboard.press('Space')
  await frames(9)
  expect(await stats()).toMatchObject({ phase: 'grind', trick: '5-0', combo: 3, x: 0 })
  await page.keyboard.press('e')
  await frames(12)
  const landing = await stats()
  expect(landing).toMatchObject({ phase: 'ride', exit: 'pop', grounded: true, bodyCount: 0 })
  expect(Math.abs(landing.x)).toBeGreaterThan(0.4)
  expect(errors).toEqual([])
})

test('links a side-entry kickflip, a heelflip into boardslide and a shove-it out', async ({ page }) => {
  await page.clock.install()
  const { demo, stats, errors } = await openGrind(page)
  const frames = await pauseGame(page)
  await demo.getByRole('button', { name: 'Side entry' }).click()
  await frames(9)
  await page.keyboard.press('x')
  await page.keyboard.press('x')
  await page.keyboard.press('f')
  await frames(12)
  expect(await stats()).toMatchObject({ flip: 'Kickflip', targetRailId: 'pier', flips: 0, spin: 360 })
  await frames(6)
  expect(await stats()).toMatchObject({
    phase: 'grind',
    landedFlip: 'Kickflip',
    combo: 1,
    flips: 1,
    landedSpin: 360,
    switched: false,
  })
  await page.keyboard.press('z')
  await page.keyboard.press('ArrowLeft+f')
  await page.keyboard.press('ArrowUp+ArrowRight+g')
  await frames(1)
  expect(await stats()).toMatchObject({ queuedFlip: 'Heelflip', queued: 'Boardslide', queuedSpin: -180 })
  await page.keyboard.press('Space')
  await frames(3)
  expect(await stats()).toMatchObject({ phase: 'ride', flip: 'Heelflip', trick: 'Boardslide' })
  await frames(5)
  expect(await stats()).toMatchObject({
    phase: 'grind',
    landedFlip: 'Heelflip',
    combo: 2,
    flips: 2,
    landedSpin: -180,
    switched: true,
  })
  await page.keyboard.press('x')
  await page.keyboard.press('ArrowRight+f')
  await page.keyboard.press('e')
  await frames(2)
  expect(await stats()).toMatchObject({ phase: 'ride', flip: 'Shove-it', exit: 'pop' })
  await frames(7)
  expect(await stats()).toMatchObject({
    grounded: true,
    landedFlip: 'Shove-it',
    flips: 3,
    spins: 3,
    landedSpin: 180,
    switched: false,
  })
  expect(errors).toEqual([])
})

test('Ridiculous hides balance during play and 50-50 restores a horizontal meter on Expert', async ({
  page,
}) => {
  const { demo, play, onRail, stats, errors } = await openGrind(page)
  const level = page.getByLabel('Difficulty', { exact: true })
  const meter = demo.getByRole('meter', { name: 'Balance' })
  await level.selectOption('Ridiculous')
  await play.click()
  await onRail()
  expect(await stats()).toMatchObject({ difficulty: 'Ridiculous', balance: null })
  await expect(meter).toBeHidden()
  await expect(demo.getByText('Too low')).toBeHidden()
  await page.getByLabel('Reset simulation').click()
  await level.selectOption('Expert')
  await page.getByLabel('Trick', { exact: true }).selectOption('50-50')
  await play.click()
  await onRail()
  expect(await stats()).toMatchObject({ difficulty: 'Expert', trick: '50-50' })
  await expect(meter).toBeVisible()
  const box = (await meter.boundingBox())!
  expect(box.width).toBeGreaterThan(box.height)
  await level.selectOption('Ridiculous')
  await expect(meter).toBeHidden()
  await expect.poll(stats).toMatchObject({ difficulty: 'Ridiculous', balance: null })
  expect(errors).toEqual([])
})

test.describe('grinding on a phone', () => {
  test.use({ isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } })
  test('all twelve starts fit in landscape and two thumbs select a shove-it out', async ({ page }) => {
    await page.setViewportSize({ width: 568, height: 320 })
    await page.clock.install()
    await page.addInitScript(() => {
      Object.defineProperty(Element.prototype, 'requestFullscreen', {
        value: undefined,
        configurable: true,
      })
    })
    await page.goto('./#/module/rail-grind')
    const demo = page.frameLocator('iframe')
    const canvas = demo.locator('canvas[data-ready][data-stats]')
    await expect(canvas).toBeVisible()
    await page.getByRole('button', { name: 'Fullscreen', exact: true }).tap()
    await expect(page.locator('.stage')).toHaveClass(/expanded/)
    const frames = await pauseGame(page)
    const button = (name: string) => demo.getByRole('button', { name, exact: true })
    await button('Tricks').tap()
    const starts = demo.getByRole('button', { name: /^Start / })
    await expect(starts).toHaveCount(12)
    expect(
      await starts.evaluateAll((nodes) =>
        nodes.every((node) => {
          const box = node.getBoundingClientRect()
          return (
            box.height >= 44 &&
            box.width >= 44 &&
            box.y >= 0 &&
            box.bottom <= innerHeight &&
            node.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2))
          )
        }),
      ),
    ).toBe(true)
    await button('Start Kickflip').tap()
    await frames(27)
    const stick = (await demo.locator('#stick').boundingBox())!
    const flip = (await button('Flip').boundingBox())!
    const cdp = await page.context().newCDPSession(page)
    const first = { id: 1, x: stick.x + stick.width * 0.82, y: stick.y + stick.height / 2 }
    const second = { id: 2, x: flip.x + flip.width / 2, y: flip.y + flip.height / 2 }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [first] })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [first, second] })
    await frames(1)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await cdp.detach()
    await button('Exit').tap()
    await frames(8)
    expect(JSON.parse((await canvas.getAttribute('data-stats'))!)).toMatchObject({
      landedFlip: 'Shove-it',
      flips: 2,
      grounded: true,
      exit: 'pop',
    })
  })
  test('starts a heelflip from Tricks and flips out with separate touch targets', async ({ page }) => {
    await page.clock.install()
    const { demo, stats, errors } = await openGrind(page)
    const frames = await pauseGame(page)
    const button = (name: string) => demo.getByRole('button', { name, exact: true })
    const right = button('Spin right')
    await expect(right).toHaveCSS('user-select', 'none')
    await right.tap()
    await frames(1)
    await right.tap()
    await frames(1)
    expect(await stats()).toMatchObject({ queuedSpin: 360 })
    await button('Tricks').tap()
    await button('Start Heelflip').tap()
    await frames(28)
    expect(await stats()).toMatchObject({
      phase: 'grind',
      landedFlip: 'Heelflip',
      flips: 1,
      landedSpin: 360,
      switched: false,
    })
    const left = (await button('Spin left').boundingBox())!
    const gauge = (await demo.getByRole('meter').locator('..').boundingBox())!
    expect(Math.min(left.width, left.height)).toBeGreaterThanOrEqual(44)
    expect(gauge.y + gauge.height).toBeLessThan(left.y)
    await expect(button('Flip')).toHaveCSS('user-select', 'none')
    const flip = (await button('Flip').boundingBox())!
    const exit = (await button('Exit').boundingBox())!
    expect(Math.min(flip.width, flip.height)).toBeGreaterThanOrEqual(44)
    expect(flip.y + flip.height).toBeLessThan(exit.y)
    expect(exit.x + exit.width).toBeLessThan((await button('Ollie').boundingBox())!.x)
    await button('Spin left').tap()
    await button('Flip').tap()
    await button('Exit').tap()
    await frames(8)
    expect(await stats()).toMatchObject({
      phase: 'ride',
      exit: 'pop',
      grounded: true,
      landedFlip: 'Kickflip',
      flips: 2,
      landedSpin: -180,
      switched: true,
    })
    expect(errors).toEqual([])
  })
  test('Side entry curves onto the bar with the magnet and misses when the slider is zero', async ({
    page,
  }) => {
    await page.clock.install()
    const { demo, stats, errors } = await openGrind(page)
    const side = demo.getByRole('button', { name: 'Side entry', exact: true })
    const magnet = page.getByRole('slider', { name: 'Rail magnet' })
    await expect(magnet).toHaveValue('0.8')
    const frames = await pauseGame(page)
    await side.tap()
    await frames(21)
    const air = await stats()
    expect(air).toMatchObject({ phase: 'ride', targetRailId: 'pier', railId: null, grounded: false })
    expect(air.x).toBeLessThan(-0.3)
    await expect(demo.getByText('Rail assist', { exact: true })).toBeVisible()
    await frames(8)
    expect(await stats()).toMatchObject({
      phase: 'grind',
      targetRailId: null,
      railId: 'pier',
      x: 0,
      replay: 'idle',
    })
    await page.getByLabel('Reset simulation').tap()
    await frames(2)
    await magnet.press('Home')
    await expect(magnet).toHaveValue('0')
    await side.tap()
    await frames(36)
    expect(await stats()).toMatchObject({
      phase: 'ride',
      combo: 0,
      grounded: true,
      targetRailId: null,
      railId: null,
    })
    expect(errors).toEqual([])
  })
  test('a short Ollie catches the same rail again and Exit jumps off on touch', async ({ page }) => {
    await page.clock.install()
    const { demo, play, stats, initial, errors } = await openGrind(page)
    await expect(page.locator('.stage').getByLabel('Difficulty')).toBeVisible()
    const ollie = demo.getByRole('button', { name: 'Ollie', exact: true })
    const choose = demo.getByRole('button', { name: 'Grind', exact: true })
    await expect(choose).toHaveCSS('user-select', 'none')
    const grindKey = (await choose.boundingBox())!
    expect(Math.min(grindKey.width, grindKey.height)).toBeGreaterThanOrEqual(44)
    expect(grindKey.y + grindKey.height).toBeLessThan((await ollie.boundingBox())!.y)
    await expect(ollie).toHaveCSS('user-select', 'none')
    await expect(ollie).toHaveCSS('touch-action', 'none')
    const { width, height } = (await ollie.boundingBox())!
    expect(Math.min(width, height)).toBeGreaterThanOrEqual(44)
    const frames = await pauseGame(page)
    await play.tap()
    await frames(29)
    expect(await stats()).toMatchObject({ phase: 'grind', replay: 'running', combo: 1 })
    const meter = (await demo.getByRole('meter').boundingBox())!
    const stick = (await demo.locator('#stick').boundingBox())!
    expect(meter.y + meter.height).toBeLessThan(stick.y)
    await ollie.tap()
    await frames(3)
    expect(await stats()).toMatchObject({
      phase: 'ride',
      replay: 'idle',
      exit: 'pop',
      bodyCount: 0,
    })
    await frames(6)
    expect(await stats()).toMatchObject({ phase: 'grind', railId: 'pier', combo: 2, x: 0 })
    const exit = demo.getByRole('button', { name: 'Exit', exact: true })
    await expect(exit).toHaveCSS('user-select', 'none')
    await exit.tap()
    await frames(12)
    const out = await stats()
    expect(out).toMatchObject({ phase: 'ride', grounded: true, bodyCount: 0 })
    expect(Math.abs(out.x)).toBeGreaterThan(0.4)
    await page.getByLabel('Reset simulation').tap()
    await frames(2)
    await expect.poll(stats).toMatchObject({
      exit: null,
      distance: 0,
      balance: 0,
      x: initial.x,
      z: initial.z,
      speed: 0,
    })
    expect(errors).toEqual([])
  })
})
