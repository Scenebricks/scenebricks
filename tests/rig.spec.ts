import { expect, test, type Locator } from '@playwright/test'

async function center(target: Locator) {
  const box = (await target.boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

test('skate rig solves the dragged paw, releases it and follows the active style', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('./#/module/skateboard')
  const frame = page.frameLocator('iframe')
  const canvas = frame.locator('canvas[data-ready]')
  const debug = page.getByRole('button', { name: 'Debug' })
  const paw = frame.getByRole('button', { name: 'Front paw' })
  const stats = async () => JSON.parse((await canvas.getAttribute('data-stats'))!)
  await expect(canvas).toBeVisible()
  await expect(paw).toHaveCount(0)
  await debug.click()
  await expect.poll(stats).toMatchObject({ activeHand: 'none' })
  expect((await stats()).rigBones).toBeGreaterThanOrEqual(18)
  const rest = await center(paw)
  await page.mouse.move(rest.x, rest.y)
  await page.mouse.down()
  await page.mouse.move(rest.x, rest.y - 40)
  await expect.poll(stats).toMatchObject({ activeHand: 'front', mode: 'idle' })
  await expect.poll(async () => (await center(paw)).y).toBeLessThan(rest.y - 15)
  await page.mouse.up()
  await expect.poll(stats).toMatchObject({ activeHand: 'none' })
  // A camera drag or latched target would move the projected wrist after release.
  await expect.poll(() => center(paw)).toEqual(rest)
  await paw.focus()
  await page.keyboard.down('ArrowUp')
  await expect.poll(stats).toMatchObject({ activeHand: 'front', mode: 'idle' })
  await page.keyboard.up('ArrowUp')
  await expect.poll(stats).toMatchObject({ activeHand: 'none' })

  await page.getByRole('button', { name: 'Play ollie' }).click()
  await expect.poll(stats).toMatchObject({ replay: 'running', activeHand: 'none' })
  await expect.poll(async () => (await stats()).speed).toBeGreaterThan(0)
  await page.getByRole('button', { name: '3D Simple' }).click()
  await expect(paw).toHaveCount(0)
  await expect(canvas).not.toHaveAttribute('data-stats', /rigBones/)
  await page.getByRole('button', { name: '3D Stylized' }).click()
  await expect(paw).toBeVisible()
  await debug.click()
  await expect(frame.getByRole('button', { name: /paw/ })).toHaveCount(0)
  expect(errors).toEqual([])
})

test.describe('touch rig', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 560 } })
  test('releases a captured paw on touch cancellation and blur', async ({ page }) => {
    await page.goto('./demo.html?module=skateboard')
    const canvas = page.locator('canvas[data-ready]')
    await expect(canvas).toBeVisible()
    await page.evaluate(() => window.postMessage({ om: 1, debug: true }, '*'))
    const paw = page.getByRole('button', { name: 'Rear paw' })
    await expect(canvas).toHaveAttribute('data-stats', /"activeHand":"none"/)
    await expect(paw).toHaveCSS('user-select', 'none')
    await expect(paw).toHaveCSS('touch-action', 'none')
    const { width, height } = (await paw.boundingBox())!
    expect(Math.min(width, height)).toBeGreaterThanOrEqual(44)
    const start = await center(paw)
    const cdp = await page.context().newCDPSession(page)
    for (const blur of [false, true]) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] })
      await expect(canvas).toHaveAttribute('data-stats', /"activeHand":"rear"/)
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ ...start, y: start.y - 38 }],
      })
      await expect.poll(async () => (await center(paw)).y).toBeLessThan(start.y - 10)
      if (blur) {
        await page.evaluate(() => window.dispatchEvent(new Event('blur')))
        await expect(paw).not.toHaveAttribute('data-om-held', '')
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
      await expect(canvas).toHaveAttribute('data-stats', /"activeHand":"none"/)
      await expect.poll(() => center(paw)).toEqual(start)
    }
    const second = await center(page.getByRole('button', { name: 'Front paw' }))
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [
        { ...start, id: 1 },
        { ...second, id: 2 },
      ],
    })
    await expect(canvas).toHaveAttribute('data-stats', /"activeHand":"both"/)
    await page.evaluate(() => window.postMessage({ om: 1, reset: true }, '*'))
    await expect(canvas).toHaveAttribute('data-stats', /"activeHand":"none"/)
    await expect(page.locator('[data-om-held]')).toHaveCount(0)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
    await cdp.detach()
  })
})
