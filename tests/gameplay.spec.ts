import { test, expect, type Page } from '@playwright/test'

test.use({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 })

type Reading = {
  x: number
  y: number
  z: number
  speed: number
  mode: string
  character: 'explorer' | 'capsule'
  replay: 'idle' | 'running' | 'done'
  events: string
}

async function openCourse(page: Page) {
  const failures: string[] = []
  page.on('pageerror', (error) => failures.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') failures.push(message.text())
  })
  page.on('response', (response) => {
    if (!response.ok() && response.status() >= 400) failures.push(response.url())
  })
  await page.goto('./demo.html?module=playground')
  const canvas = page.locator('canvas[data-ready][data-stats]')
  await expect(canvas).toBeVisible({ timeout: 30_000 })
  const reading = async () => JSON.parse((await canvas.getAttribute('data-stats'))!) as Reading
  const send = (message: Record<string, boolean | Reading['character']>) =>
    page.evaluate((data) => window.postMessage({ om: 1, ...data }, '*'), message)
  const waitFor = (predicate: (reading: Reading) => boolean, timeout = 10_000) =>
    expect
      .poll(async () => predicate(await reading()), { timeout, intervals: [100, 200, 300] })
      .toBe(true)
  await waitFor((s) => s.mode === 'idle' && s.z === 8)
  return { canvas, reading, send, waitFor, failures }
}

test('keyboard steering, a manual replay interruption and reset', async ({ page }) => {
  const { canvas, send, waitFor, failures } = await openCourse(page)
  await canvas.focus()
  await page.keyboard.down('w')
  await waitFor((s) => s.z < 7)
  await page.keyboard.up('w')
  await waitFor((s) => s.speed === 0)
  await send({ replay: true })
  await waitFor((s) => s.replay === 'running')
  await page.keyboard.down('d')
  await waitFor((s) => s.replay === 'idle' && s.x > 0.1)
  await page.keyboard.up('d')
  await send({ reset: true })
  await waitFor((s) => s.x === 0 && s.z === 8 && s.mode === 'idle' && s.events === '')
  expect(failures).toEqual([])
})

test('real-time course replay crosses the pool and finishes on dry land', async ({ page }) => {
  test.setTimeout(90_000)
  const { send, reading, waitFor, failures } = await openCourse(page)
  expect((await reading()).character).toBe('explorer')
  await send({ replay: true })
  await waitFor((s) => s.replay === 'running')
  await send({ character: 'capsule' })
  await waitFor((s) => s.character === 'capsule' && s.replay === 'running')
  await waitFor((s) => s.replay === 'done' && s.mode === 'idle', 60_000)
  const result = await reading()
  expect(result.events.split(',')).toEqual([
    'jump',
    'jump',
    'land',
    'climb',
    'ledge',
    'mantle',
    'land',
    'attach',
    'swing',
    'release',
    'water-enter',
    'swim',
    'water-exit',
    'climb',
    'ledge',
    'mantle',
    'land',
  ])
  expect(result.y).toBeCloseTo(0.51, 1)
  expect(result.z).toBeLessThan(-27)
  await send({ character: 'explorer' })
  await waitFor((s) => s.character === 'explorer' && s.z === result.z && s.replay === 'done')
  expect(failures).toEqual([])
})

test.describe('touch input', () => {
  test.use({ hasTouch: true, viewport: { width: 720, height: 405 }, deviceScaleFactor: 1 })
  test('a held joystick works with a simultaneous action button and releases cleanly', async ({
    page,
  }) => {
    const { waitFor, failures } = await openCourse(page)
    const stick = page.locator('#stick')
    const sprint = page.getByRole('button', { name: 'sprint' })
    await expect(stick).toBeVisible()
    await expect(sprint).toBeVisible()
    const pad = (await stick.boundingBox())!
    const button = (await sprint.boundingBox())!
    // Playwright's tap is a single contact. Chromium's touch API keeps two real
    // touch pointers down between events so the canvas can simulate a sprint.
    const cdp = await page.context().newCDPSession(page)
    const touchPoints = [
      { id: 1, x: pad.x + pad.width / 2, y: pad.y + pad.height / 2 },
      { id: 2, x: button.x + button.width / 2, y: button.y + button.height / 2 },
    ]
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints })
    touchPoints[0].y -= 32
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints })
    await waitFor((s) => s.mode === 'sprint' && s.z < 8 && s.speed > 5.6)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await waitFor((s) => s.mode === 'idle' && s.speed === 0 && s.z < 8)
    await cdp.detach()
    expect(failures).toEqual([])
  })
})
