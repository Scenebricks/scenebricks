import { expect, test, type Page } from '@playwright/test'

async function open(page: Page) {
  const issues: string[] = []
  page.on('pageerror', (error) => issues.push(error.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') issues.push(msg.text())
  })
  page.on('response', (res) => {
    if (res.status() >= 400) issues.push(res.url())
  })
  await page.clock.install()
  await page.goto('./#/module/parachute')
  const view = page.frameLocator('iframe')
  const canvas = view.locator('canvas[data-ready][data-stats]')
  await expect(canvas).toBeVisible()
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 1500)))
  const stats = async () => JSON.parse((await canvas.getAttribute('data-stats'))!)
  const button = (name: string) => view.getByRole('button', { name, exact: true })
  const step = async (n: number) => {
    for (let i = 0; i < n; i++) await page.clock.fastForward(100)
    return stats()
  }
  return { step, button, issues, stats }
}

test('jumps from the plane, requires an explicit pull and carries a late fall into the rig', async ({
  page,
}) => {
  test.setTimeout(90000)
  const { stats, step, button, issues } = await open(page)
  expect(await stats()).toMatchObject({ phase: 'packed', canopy: 0 })
  await button('Jump').click()
  const air = await step(86)
  expect(air).toMatchObject({ phase: 'freefall', canopy: 0, pullHeight: 0 })
  expect(air.vertical).toBeLessThan(-43)
  expect(air.y).toBeLessThan(350)
  await page.keyboard.press('e')
  const pulling = await step(6)
  expect(pulling.phase).toBe('opening')
  expect(pulling.canopy).toBeGreaterThan(0)
  expect(pulling.canopy).toBeLessThan(1)
  await page.keyboard.down('a')
  const bank = await step(15)
  await page.keyboard.up('a')
  expect(bank).toMatchObject({ phase: 'canopy', canopy: 1 })
  expect(bank.bank).toBeLessThan(-0.32)
  await page.getByLabel('Reset simulation').click()
  await step(2)
  await page.getByRole('checkbox', { name: 'Slow motion at pull window' }).uncheck()
  await button('Jump').click()
  expect(await step(126)).toMatchObject({ phase: 'freefall', rate: 1 })
  const miss = await step(30)
  expect(miss).toMatchObject({ phase: 'crash', ragdollBodies: 6, points: null, pullHeight: 0 })
  expect(miss.impactSpeed).toBeGreaterThan(50)
  await button('Jump again').click()
  expect(await step(3)).toMatchObject({ phase: 'freefall', canopy: 0, ragdollBodies: 0 })
  expect(issues).toEqual([])
})

test('plays a full skydive, scores a safe landing and lets a player take over', async ({ page }) => {
  test.setTimeout(90000)
  const { step, issues } = await open(page)
  const play = page.getByRole('button', { name: 'Play jump', exact: true })
  await play.click()
  expect(await step(131)).toMatchObject({ phase: 'opening', replay: 'running' })
  expect(await step(20)).toMatchObject({ phase: 'canopy', canopy: 1 })
  const end = await step(135)
  expect(end).toMatchObject({ phase: 'landed', replay: 'done', points: 100, ragdollBodies: 0 })
  expect(end.miss).toBeLessThan(0.8)
  expect(end.impactSpeed).toBeLessThan(4)
  await page.getByRole('checkbox', { name: 'Landing target and points' }).uncheck()
  expect(await step(3)).toMatchObject({ points: null, miss: null })
  await play.click()
  await step(30)
  await page.keyboard.down('w')
  const tuck = await step(8)
  await page.keyboard.up('w')
  expect(tuck.replay).toBe('idle')
  expect(tuck.dive).toBeGreaterThan(0.9)
  expect(issues).toEqual([])
})

test.describe('mobile skydive', () => {
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  })
  test('a single tap pulls in slow motion and changes the same control into a brake', async ({
    page,
  }) => {
    test.setTimeout(90000)
    const { step, button, issues } = await open(page)
    await button('Jump').tap()
    await step(2)
    const pull = button('Open chute')
    await expect(pull).toHaveCSS('user-select', 'none')
    const box = (await pull.boundingBox())!
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44)
    const at = await step(144)
    expect(at).toMatchObject({ phase: 'freefall', rate: 0.35, canopy: 0 })
    expect(Math.abs(at.y - at.cueHeight)).toBeLessThan(4)
    await pull.tap()
    expect(await step(5)).toMatchObject({ phase: 'opening', rate: 1 })
    await expect(button('Flare')).toBeVisible()
    expect(await step(20)).toMatchObject({ phase: 'canopy', canopy: 1 })
    const end = await step(130)
    expect(end.phase).toBe('landed')
    expect(end.points).toBeGreaterThan(40)
    expect(issues).toEqual([])
  })
})
