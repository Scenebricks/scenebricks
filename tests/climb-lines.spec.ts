import { expect, test, type Page } from '@playwright/test'

async function exercise(page: Page, id: string) {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.clock.install()
  await page.goto('./demo.html?module=' + id)
  const canvas = page.locator('canvas[data-ready][data-stats]')
  await expect(canvas).toBeVisible()
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 1500)))
  const stats = async () => JSON.parse((await canvas.getAttribute('data-stats'))!)
  async function frames(n: number) {
    for (let i = 0; i < n; i++) await page.clock.fastForward(100)
  }
  const send = async (action: 'replay' | 'reset') =>
    page.evaluate((key) => window.postMessage({ om: 1, [key]: true }, '*'), action)
  return { errors, stats, frames, send }
}

test('climbs a hanging rope, jumps to the next one and replays to the far deck', async ({ page }) => {
  await page.setViewportSize({ width: 720, height: 425 })
  const { errors, stats, frames, send } = await exercise(page, 'rope-climb')
  expect(await stats()).toMatchObject({ mode: 'rope', rope: 'R1', transfers: 0 })
  await page.keyboard.down('w')
  await frames(7)
  await page.keyboard.up('w')
  expect((await stats()).climbed).toBeGreaterThan(0.9)
  await page.keyboard.press('Space')
  await frames(2)
  expect(await stats()).toMatchObject({ mode: 'air', rope: null })
  await frames(8)
  expect(await stats()).toMatchObject({ mode: 'rope', rope: 'R2', transfers: 1 })
  await send('replay')
  await frames(52)
  expect(await stats()).toMatchObject({ mode: 'deck', transfers: 2, replay: 'done', y: 2.65 })
  await send('reset')
  await frames(2)
  expect(await stats()).toMatchObject({ mode: 'rope', rope: 'R1', transfers: 0 })
  expect(errors).toEqual([])
})

test.describe('cargo net on a phone', () => {
  test.use({ viewport: { width: 390, height: 354 }, isMobile: true, hasTouch: true })
  test('hops two rows, traverses with the stick, pulls onto the deck and climbs down', async ({
    page,
  }) => {
    const { errors, stats, frames, send } = await exercise(page, 'net-climb')
    const hop = page.getByRole('button', { name: 'Hop', exact: true })
    await expect(hop).toHaveCSS('user-select', 'none')
    await hop.tap()
    await frames(2)
    expect((await stats()).mode).toBe('hop')
    await frames(5)
    expect(await stats()).toMatchObject({ mode: 'hold', row: 8, holds: 4 })
    const s = (await page.locator('#stick').boundingBox())!
    const cdp = await page.context().newCDPSession(page)
    async function move(dx: number, dy: number) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: s.x + s.width * (0.5 + 0.3 * dx), y: s.y + s.height * (0.5 + 0.3 * dy) }],
      })
      await frames(6)
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await frames(6)
    }
    await move(1, 0)
    expect(await stats()).toMatchObject({ row: 8, column: 10 })
    await send('replay')
    await frames(85)
    expect(await stats()).toMatchObject({ mode: 'deck', replay: 'done', row: 19 })
    await move(0, 1)
    expect(await stats()).toMatchObject({ mode: 'hold', row: 19, holds: 4 })
    await move(0, 1)
    expect((await stats()).row).toBeLessThan(19)
    expect(errors).toEqual([])
  })
})
