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
  await page.goto('./#/module/helicopter')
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

test('hoists the live crate, delivers it, lands, then yields to manual yaw', async ({ page }) => {
  test.setTimeout(90000)
  const { step, issues, button } = await open(page)
  const play = page.getByRole('button', { name: 'Play task', exact: true })
  await play.click()
  const hauling = await step(42)
  expect(hauling).toMatchObject({ replay: 'running', phase: 'cross', attached: true })
  expect(hauling.cargoY).toBeGreaterThan(6)
  expect(hauling.cargoZ).toBeGreaterThan(hauling.z)
  const end = await step(100)
  expect(end).toMatchObject({
    delivered: true,
    complete: true,
    replay: 'done',
    grounded: true,
    y: 7,
    attached: false,
  })
  expect(end.cargoY).toBeCloseTo(4.72, 1)
  await button('Camera').click()
  expect((await step(1)).view).toBe('Side')
  await play.click()
  await step(25)
  await page.frameLocator('iframe').locator('canvas').focus()
  await page.keyboard.down('e')
  const takeover = await step(9)
  await page.keyboard.up('e')
  expect(takeover.replay).toBe('idle')
  expect(takeover.heading).toBeLessThan(-0.4)
  await page.getByLabel('Reset simulation').click()
  expect(await step(3)).toMatchObject({ command: 'Hook', attached: false, delivered: false, z: 0 })
  expect(issues).toEqual([])
})
test.describe('touch helicopter', () => {
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  })
  test('flies one leg per tap with a separate hook, drop and landing', async ({ page }) => {
    test.setTimeout(90000)
    const { step, issues, button } = await open(page)
    for (const title of ['Up', 'Down', 'Left', 'Right', 'Reel', 'Out']) {
      const b = button(title)
      await expect(b).toHaveCSS('user-select', 'none')
      const box = (await b.boundingBox())!
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44)
    }
    await button('Hook').tap()
    expect(await step(5)).toMatchObject({ attached: true, command: 'Fly' })
    await button('Fly').tap()
    expect(await step(95)).toMatchObject({ attached: true, command: 'Drop', delivered: false })
    await button('Drop').tap()
    expect(await step(24)).toMatchObject({ attached: false, command: 'Land', delivered: true })
    await button('Land').tap()
    expect(await step(64)).toMatchObject({ complete: true, grounded: true })
    expect(issues).toEqual([])
  })
})
