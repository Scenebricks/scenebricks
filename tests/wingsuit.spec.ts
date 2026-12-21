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
  await page.goto('./#/module/wingsuit')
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

test('flies the full fjord through ten gates, then lets the player take over and dive', async ({
  page,
}) => {
  test.setTimeout(110000)
  await page.setViewportSize({ width: 930, height: 730 })
  const { step, issues, stats, button } = await open(page)
  expect(await stats()).toMatchObject({ phase: 'ready', rings: 0, y: 300 })
  const play = page.getByRole('button', { name: 'Play flight', exact: true })
  await play.click()
  expect(await step(29)).toMatchObject({ phase: 'flight', rings: 1, passed: 1, replay: 'running' })
  const end = await step(264)
  expect(end).toMatchObject({ phase: 'finish', rings: 10, passed: 10, replay: 'done' })
  expect(end.z).toBeLessThanOrEqual(-820)
  await expect(button('Fly again')).toBeVisible()
  await play.click()
  await step(24)
  await page.keyboard.down('a')
  const turn = await step(10)
  await page.keyboard.up('a')
  expect(turn.replay).toBe('idle')
  expect(turn.bank).toBeLessThan(-0.75)
  await page.getByLabel('Reset simulation').click()
  expect(await step(2)).toMatchObject({ phase: 'ready', rings: 0, time: 0 })
  await button('Fly').click()
  await page.keyboard.down('w')
  const dive = await step(27)
  expect(dive.speed).toBeGreaterThan(38)
  expect(dive.pitch).toBeLessThan(-0.75)
  const splash = await step(65)
  await page.keyboard.up('w')
  expect(splash).toMatchObject({ phase: 'contact', speed: 0, clearance: 0 })
  expect(splash.impactSpeed).toBeGreaterThan(55)
  await button('Fly again').click()
  expect(await step(2)).toMatchObject({ phase: 'flight', passed: 0, impactSpeed: 0 })
  expect(issues).toEqual([])
})

test.describe('mobile wingsuit', () => {
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  })
  test('a held Dive builds speed, Flare pitches up and cancel releases the suit', async ({ page }) => {
    const { step, button, issues } = await open(page)
    await button('Fly').tap()
    const cdp = await page.context().newCDPSession(page)
    async function hold(name: string) {
      const target = button(name)
      await expect(target).toHaveCSS('user-select', 'none')
      const b = (await target.boundingBox())!
      expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(44)
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: b.x + b.width / 2, y: b.y + b.height / 2 }],
      })
    }
    await hold('Dive')
    const dive = await step(23)
    expect(dive.speed).toBeGreaterThan(37)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await hold('Flare')
    const flare = await step(29)
    expect(flare.pitch).toBeGreaterThan(0)
    expect(flare.speed).toBeLessThan(dive.speed)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
    expect(Math.abs((await step(16)).dive)).toBeLessThan(0.02)
    expect(issues).toEqual([])
  })
})
