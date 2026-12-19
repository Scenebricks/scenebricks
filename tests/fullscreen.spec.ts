import { expect, test } from '@playwright/test'

test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } })

test('mobile stage fills the viewport, keeps the scene and releases page controls on exit', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(Element.prototype, 'requestFullscreen', {
      value: undefined,
      configurable: true,
    })
  })
  await page.goto('./#/playground')
  const stage = page.locator('.stage')
  const canvas = page.frameLocator('iframe').locator('canvas')
  const enter = page.getByRole('button', { name: 'Fullscreen', exact: true })
  const exit = page.getByRole('button', { name: 'Exit fullscreen' })
  await expect(canvas).toHaveAttribute('data-ready', 'true')
  await canvas.evaluate((node) => node.setAttribute('data-original', 'yes'))
  await page.evaluate(() => window.scrollTo(0, 100))
  const scroll = await page.evaluate(() => window.scrollY)
  expect(scroll).toBeGreaterThan(0)
  await enter.tap()
  await expect(exit).toBeVisible()
  await expect(page.locator('html')).toHaveCSS('overflow', 'hidden')

  for (const size of [
    { width: 390, height: 844 },
    { width: 844, height: 390 },
    { width: 320, height: 568 },
  ]) {
    await page.setViewportSize(size)
    await expect.poll(() => stage.boundingBox()).toEqual({ x: 0, y: 0, ...size })
    const bar = stage.locator('.bar')
    expect(await bar.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
    const controls = page.frameLocator('iframe').locator('#stick, #touch button')
    await expect(controls).toHaveCount(8)
    expect(
      await controls.evaluateAll((targets) =>
        targets.every((el) => {
          const { x, y, width, height } = el.getBoundingClientRect()
          return (
            x >= 0 &&
            y >= 0 &&
            x + width <= innerWidth &&
            y + height <= innerHeight &&
            document.elementFromPoint(x + width / 2, y + height / 2) === el
          )
        }),
      ),
    ).toBe(true)
    for (const button of await bar.getByRole('button').all()) {
      await expect(button).toHaveCSS('user-select', 'none')
      const box = await button.boundingBox()
      expect(box?.height).toBeGreaterThanOrEqual(44)
      expect(box?.width).toBeGreaterThanOrEqual(44)
    }
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await exit.tap()
  await expect(enter).toBeFocused()
  await expect(page.locator('html')).not.toHaveCSS('overflow', 'hidden')
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(scroll)
  await expect(canvas).toHaveAttribute('data-original', 'yes')
  await expect(page.locator('.intro')).not.toHaveCSS('user-select', 'none')

  // An exposed API may still reject a request for this element.
  await page.evaluate(() => {
    Object.defineProperty(document, 'fullscreenEnabled', { value: true })
    Object.defineProperty(Element.prototype, 'requestFullscreen', {
      value: () => Promise.reject(new TypeError('Fullscreen unavailable')),
    })
  })
  await enter.tap()
  await expect(exit).toBeVisible()
  await canvas.tap()
  await page.keyboard.press('Escape')
  await expect(enter).toBeFocused()
  await expect(page.locator('.alert')).toHaveCount(0)
  await enter.tap()
  await expect(exit).toBeVisible()
  await page.goto('./#/docs')
  await expect(stage).toHaveCount(0)
  await expect(page.locator('html')).not.toHaveCSS('overflow', 'hidden')
  await expect(page.locator('[inert]')).toHaveCount(0)
})
