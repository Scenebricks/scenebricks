import { expect, test, type Page } from '@playwright/test'

async function openPipe(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.clock.install()
  await page.goto('./demo.html?module=halfpipe')
  const canvas = page.locator('canvas[data-ready][data-stats]')
  await expect(canvas).toBeVisible()
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 2000)))
  const stats = async () => JSON.parse((await canvas.getAttribute('data-stats'))!)
  async function advance(tenths: number) {
    for (let i = 0; i < tenths; i++) await page.clock.fastForward(100)
    return stats()
  }
  return { errors, advance, start: page.getByRole('button', { name: 'Ride halfpipe' }) }
}

test('connects boosted spins on opposite halfpipe walls with a real gravity return', async ({
  page,
}) => {
  const { errors, advance, start } = await openPipe(page)
  await start.click()
  await page.keyboard.down('w')
  try {
    await page.keyboard.press('Space')
    await page.keyboard.press('x')
    await page.keyboard.press('x')
    await page.keyboard.press('f')
    const first = await advance(17)
    expect(first).toMatchObject({ phase: 'air', wall: -1, grounded: false, spin: 360, flip: 'Kickflip' })
    expect(first.height).toBeGreaterThan(1)
    const landing = await advance(13)
    expect(landing).toMatchObject({
      phase: 'ride',
      landings: 1,
      landedSpin: 360,
      landedFlip: 'Kickflip',
    })
    expect(landing.bestAir).toBeGreaterThan(3)
    await page.keyboard.press('z')
    const next = await advance(19)
    expect(next).toMatchObject({ phase: 'air', wall: 1, spin: -180, launches: 2 })
    // The player can wait until the board is actually in the air to flick.
    await page.keyboard.press('ArrowLeft+f')
    expect(await advance(2)).toMatchObject({ phase: 'air', flip: 'Heelflip' })
    expect(await advance(13)).toMatchObject({
      phase: 'ride',
      grounded: true,
      landings: 2,
      spins: 2,
      flips: 2,
      switched: true,
      landedFlip: 'Heelflip',
    })
  } finally {
    await page.keyboard.up('w')
  }
  expect(errors).toEqual([])
})

test.describe('halfpipe on a phone', () => {
  test.use({ isMobile: true, hasTouch: true, viewport: { width: 348, height: 320 } })
  test('keeps pending trick taps when a second thumb starts the run in the same frame', async ({
    page,
  }) => {
    const { errors, advance, start } = await openPipe(page)
    for (const name of ['Spin left', 'Flip', 'Boost'])
      await page.getByRole('button', { name, exact: true }).tap()
    await start.tap()
    expect(await advance(1)).toMatchObject({ queuedSpin: -180, queuedFlip: 'Kickflip', boost: true })
    expect(await advance(16)).toMatchObject({ phase: 'air', spin: -180, flip: 'Kickflip' })
    expect(await advance(13)).toMatchObject({ landings: 1, switched: true, grounded: true })
    expect(errors).toEqual([])
  })
  test('queues a shoulder turn and flip, then keeps both across a touch start', async ({ page }) => {
    const { errors, advance, start } = await openPipe(page)
    const left = page.getByRole('button', { name: 'Spin left' })
    await expect(left).toHaveCSS('user-select', 'none')
    await left.tap()
    await page.getByRole('button', { name: 'Flip', exact: true }).tap()
    await page.getByRole('button', { name: 'Boost' }).tap()
    expect(await advance(1)).toMatchObject({ queuedSpin: -180, queuedFlip: 'Kickflip', boost: true })
    await start.tap()
    expect(await advance(17)).toMatchObject({ phase: 'air', spin: -180, flip: 'Kickflip' })
    expect(await advance(13)).toMatchObject({ landings: 1, switched: true, grounded: true })
    expect(errors).toEqual([])
  })
})
