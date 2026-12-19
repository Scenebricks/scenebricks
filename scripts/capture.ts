import { chromium } from '@playwright/test'
import { mkdirSync, readFileSync } from 'node:fs'
import type { CatalogEntry } from '../packages/module-schema/types'
export async function capture(base: string, folder: string, catalog: CatalogEntry[]) {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  const issues: string[] = []
  mkdirSync(folder, { recursive: true })
  try {
    const page = await browser.newPage()
    page.on('pageerror', (e) => issues.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') issues.push(m.text())
    })
    page.on('response', (r) => {
      if (r.status() >= 400) issues.push(r.url())
    })
    await page.route('**/*', (route) => {
      if (new URL(route.request().url()).origin !== new URL(base).origin) {
        issues.push(route.request().url())
        return route.abort()
      }
      return route.continue()
    })
    for (const m of [...catalog, { id: 'hero' }]) {
      const hero = m.id === 'hero'
      await page.setViewportSize(hero ? { width: 1700, height: 700 } : { width: 880, height: 494 })
      await page.goto(base + 'demo.html?capture=1&module=' + (hero ? 'third-person&hero=1' : m.id))
      await page.waitForSelector('canvas[data-ready]', { timeout: 18000 }).catch(async (e) => {
        throw Error(m.id + ' ' + (await page.locator('body').innerText()) + ' ' + issues + ' ' + e)
      })
      const image = await page.screenshot({
        type: 'jpeg',
        quality: 92,
        path: folder + '/' + m.id + '.jpg',
      })
      if (image.length < 4500 || issues.length)
        throw Error(m.id + ' screenshot or resource error ' + issues)
      console.log('Captured', m.id, image.length)
    }
  } finally {
    await browser.close()
  }
}
if (process.argv[2]?.startsWith('http://localhost:')) {
  await capture(
    process.argv[2],
    'apps/website/public/thumbnails',
    JSON.parse(readFileSync('apps/website/public/registry/index.json', 'utf8')),
  )
}
