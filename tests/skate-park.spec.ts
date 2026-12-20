import { test, expect, type Page } from '@playwright/test'

async function setup(page: Page) {
  const issues: string[] = []
  page.on('pageerror', (e) => issues.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') issues.push(m.text())
  })
  page.on('response', (r) => {
    if (r.status() >= 400) issues.push(r.url())
  })
  await page.clock.install()
  await page.goto('./#/module/skate-park')
  const game = page.frameLocator('iframe')
  const canvas = game.locator('canvas[data-ready][data-stats]')
  await expect(canvas).toBeVisible()
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 2000)))
  const run = async (n: number) => {
    for (let i = 0; i < n; i++) await page.clock.fastForward(100)
  }
  const stats = async () => JSON.parse((await canvas.getAttribute('data-stats'))!)
  const key = (name: string) => game.getByRole('button', { name, exact: true })
  const zone = async (name: string) => {
    await key('Park').click()
    await key(name).click()
    await run(1)
    expect((await stats()).line).toBe(name)
  }
  return { key, game, stats, zone, run, issues }
}

test('takes a spinning transfer, regrinds in reverse across the gap, then descends the stair rail', async ({
  page,
}) => {
  const { key, stats, zone, run, issues } = await setup(page)
  await key('Ride curves').click()
  await run(26)
  expect(await stats()).toMatchObject({ railId: 'coral', rightRailId: 'lagoon', combo: 1 })
  await page.keyboard.press('x')
  await page.keyboard.press('f')
  await page.keyboard.down('d')
  await page.keyboard.down('Space')
  await run(1)
  await page.keyboard.up('Space')
  await run(1)
  await page.keyboard.up('d')
  expect(await stats()).toMatchObject({
    phase: 'ride',
    targetRailId: 'lagoon',
    spin: 180,
    flip: 'Kickflip',
  })
  await run(6)
  expect(await stats()).toMatchObject({
    railId: 'lagoon',
    transfers: 1,
    landedSpin: 180,
    landedFlip: 'Kickflip',
  })
  await key('Transfer left').click()
  await run(7)
  expect(await stats()).toMatchObject({ railId: 'coral', combo: 3, transfers: 2 })
  await zone('Stairs')
  await key('Ride stairs').click()
  await run(26)
  const above = await stats()
  expect(above).toMatchObject({ railId: 'steps', transfers: 0 })
  await run(14)
  const below = await stats()
  expect(below.y).toBeLessThan(above.y - 1.4)
  expect(below.speed).toBeGreaterThan(above.speed + 2)
  await run(8)
  expect(await stats()).toMatchObject({ exit: 'end', grounded: true, y: 0 })
  expect(issues).toEqual([])
})

test('plays the drop, carries a 360 over the gap, traverses the bowl and catches air above a pipe', async ({
  page,
}) => {
  test.setTimeout(90000)
  const { zone, stats, run, issues } = await setup(page)
  const play = page.getByRole('button', { name: 'Play line', exact: true })
  await zone('Big air')
  await play.click()
  await run(45)
  expect(await stats()).toMatchObject({ spin: 360, flip: 'Kickflip', grounded: false })
  await run(12)
  expect(await stats()).toMatchObject({ landedSpin: 360, landedFlip: 'Kickflip', grounded: true })
  await zone('Bowl')
  await play.click()
  await run(32)
  expect((await stats()).y).toBeCloseTo(-3.1)
  await run(25)
  const end = await stats()
  expect(end.y).toBeCloseTo(0)
  expect(end.z).toBeLessThan(-35)
  await zone('Bowl')
  await page.frameLocator('iframe').getByRole('button', { name: 'Spine air' }).click()
  await run(37)
  await page.keyboard.press('x')
  await page.keyboard.press('f')
  await run(23)
  expect(await stats()).toMatchObject({ grounded: false, spin: 180, flip: 'Kickflip' })
  await run(6)
  expect(await stats()).toMatchObject({ grounded: true, landedSpin: 180, landedFlip: 'Kickflip' })
  await zone('Halfpipe')
  await page.keyboard.press('z')
  await page.keyboard.press('ArrowLeft+f')
  await run(18)
  expect(await stats()).toMatchObject({ pipe: 'air', mode: 'halfpipe', spin: -180, flip: 'Heelflip' })
  await run(9)
  expect(await stats()).toMatchObject({
    pipe: 'ride',
    landings: 1,
    landedSpin: -180,
    landedFlip: 'Heelflip',
  })
  expect(issues).toEqual([])
})

test.describe('park on a phone', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } })
  test('touch targets transfer both ways and cannot select the button text', async ({ page }) => {
    const { key, game, run, stats, issues } = await setup(page)
    await key('Park').tap()
    await expect(game.getByRole('dialog', { name: 'Park lines' })).toBeVisible()
    await key('Twin curves').tap()
    await key('Spin right').tap()
    await key('Flip').tap()
    await key('Ride curves').tap()
    await run(26)
    expect(await stats()).toMatchObject({ railId: 'coral', landedSpin: 180, landedFlip: 'Kickflip' })
    for (const [side, target] of [
      ['right', 'lagoon'],
      ['left', 'coral'],
    ]) {
      const action = key('Transfer ' + side)
      await expect(action).toHaveCSS('user-select', 'none')
      const box = (await action.boundingBox())!
      const gauge = (await game.getByRole('meter').locator('..').boundingBox())!
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44)
      expect(gauge.x + gauge.width).toBeLessThan(box.x)
      await action.tap()
      await run(7)
      expect((await stats()).railId).toBe(target)
    }
    expect((await stats()).transfers).toBe(2)
    expect(issues).toEqual([])
  })
})
