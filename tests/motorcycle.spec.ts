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
  await page.goto('./#/module/motorcycle')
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

test('rides on the rear tyre, drifts then spins on the front wheel using keyboard input', async ({
  page,
}) => {
  test.setTimeout(90000)
  const { step, button, issues } = await open(page)
  await page.frameLocator('iframe').locator('canvas').click()
  const key = page.keyboard
  await key.down('e')
  const rear = await step(23)
  expect(rear).toMatchObject({ mode: 'wheelie', contact: 'rear', replay: 'idle' })
  expect(rear.pitch).toBeGreaterThan(40)
  await key.up('e')
  await key.down('w')
  await step(10)
  await key.down('Shift')
  await key.down('d')
  const drift = await step(11)
  expect(drift.mode).toBe('drift')
  expect(drift.slip).toBeGreaterThan(35)
  await key.up('d')
  await key.up('Shift')
  await step(8)
  await key.up('w')
  await key.down('s')
  await key.down('a')
  const front = await step(30)
  expect(front).toMatchObject({ contact: 'front', mode: 'stoppie', speed: 0 })
  expect(front.pitch).toBeLessThan(-48)
  expect(front.spin).toBeGreaterThan(360)
  await key.up('a')
  await key.up('s')
  expect(await step(13)).toMatchObject({ contact: 'both', mode: 'ride', falls: 0 })
  await button('Camera').click()
  expect(await step(2)).toMatchObject({ view: 'Side' })
  await page.getByLabel('Reset simulation').click()
  expect(await step(3)).toMatchObject({ spin: 0, x: 0, z: 28, mode: 'ride' })
  expect(issues).toEqual([])
})
test('changes rig in a moving wheelie and offers an opt-in model installation', async ({ page }) => {
  const { step, issues } = await open(page)
  await page.getByRole('button', { name: 'Play line', exact: true }).click()
  const a = await step(19)
  expect(a).toMatchObject({ mode: 'wheelie', visualProfile: '3d-stylized' })
  const style = page.getByRole('group', { name: 'Visual style' })
  await style.getByRole('button', { name: '3D Simple' }).click()
  const b = await step(7)
  expect(b).toMatchObject({ mode: 'wheelie', visualProfile: '3d-simple', replay: 'running' })
  expect(b.z).toBeLessThan(a.z)
  await style.getByRole('button', { name: '3D Stylized' }).click()
  expect(await step(2)).toMatchObject({ mode: 'wheelie', visualProfile: '3d-stylized' })
  const command = page.locator('.reference pre').first()
  await expect(command).not.toContainText('--with-model')
  await page.getByRole('button', { name: 'With 3D model', exact: true }).click()
  await expect(command).toContainText('motorcycle@0.1.0 --with-model')
  await expect(page.getByRole('link', { name: 'View model source' })).toHaveAttribute(
    'href',
    './registry/motorcycle/model.ts',
  )
  await page.getByRole('button', { name: 'Mechanics only', exact: true }).click()
  await expect(command).not.toContainText('--with-model')
  expect(issues).toEqual([])
})
test.describe('on a phone', () => {
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  })
  test('keeps the balance gauge clear of the style switch in landscape fullscreen', async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 })
    await page.addInitScript(() => {
      Object.defineProperty(Element.prototype, 'requestFullscreen', {
        configurable: true,
        value: undefined,
      })
    })
    const { step, issues } = await open(page)
    await page.getByRole('button', { name: 'Fullscreen', exact: true }).click()
    await step(4)
    await page.getByRole('button', { name: 'Play line', exact: true }).click()
    expect((await step(20)).mode).toBe('wheelie')
    const switcher = (await page.getByRole('group', { name: 'Visual style' }).boundingBox())!
    const meter = (await page.frameLocator('iframe').locator('.bike-meter').boundingBox())!
    expect(meter.x).toBeGreaterThan(switcher.x + switcher.width)
    expect(meter.x + meter.width).toBeLessThan(844)
    expect(issues).toEqual([])
  })
  test('holds a wheelie across buttons and returns to both wheels after cancellation', async ({
    page,
  }) => {
    const { button, step, issues } = await open(page)
    const cdp = await page.context().newCDPSession(page)
    const point = async (name: string) => {
      const box = (await button(name).boundingBox())!
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44)
      return [{ x: box.x + box.width / 2, y: box.y + box.height / 2, id: 1 }]
    }
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: await point('Wheelie'),
    })
    await step(12)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: await point('Brake') })
    expect(await step(9)).toMatchObject({ mode: 'wheelie' })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
    expect(await step(13)).toMatchObject({ contact: 'both', mode: 'ride' })
    expect(await button('Wheelie').evaluate(() => window.getSelection()?.toString())).toBe('')
    expect(issues).toEqual([])
  })
})
