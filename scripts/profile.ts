import { chromium } from '@playwright/test'
import { serve } from './serve.ts'

// Opt-in hardware check. Use an isolated, headless installation of Chrome and the production build.
const server = await serve(0)
let browser
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  console.log('Chrome', browser.version())
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url())
  })
  const scenes = process.argv.includes('--grind')
    ? ['rail-grind']
    : process.argv.includes('--fall')
      ? ['active-ragdoll']
      : ['playground', 'stylized-water', 'realistic-water']
  for (const id of scenes) {
    await page.goto(server.base + 'demo.html?module=' + id)
    await page.waitForSelector('canvas[data-ready]', { timeout: 15000 })
    const result = await page.evaluate(async (id) => {
      const c = document.querySelector('canvas')!,
        gpu = c.getContext('webgl2')
      const info = gpu?.getExtension('WEBGL_debug_renderer_info')
      const adapter = !gpu && navigator.gpu ? (await navigator.gpu.requestAdapter())?.info : null
      const renderer = info
        ? gpu!.getParameter(info.UNMASKED_RENDERER_WEBGL)
        : adapter
          ? [adapter.vendor, adapter.architecture, adapter.description]
          : null
      await new Promise((r) => setTimeout(r, 3000))
      if (id === 'playground' || id === 'active-ragdoll' || id === 'rail-grind')
        window.postMessage({ om: 1, replay: true }, '*')
      const samples: number[] = []
      const measure = () => new Promise<number>((r) => requestAnimationFrame(r))
      let last = await measure()
      const start = last
      do {
        const now = await measure()
        samples.push(now - last)
        last = now
      } while (last - start < 10000)
      samples.sort((a, b) => a - b)
      return {
        id,
        dimensions: [c.width, c.height],
        renderer,
        duration: last - start,
        count: samples.length,
        fps: (samples.length * 1e3) / (last - start),
        median: samples[Math.floor(samples.length * 0.5)],
        p95: samples[Math.floor(samples.length * 0.95)],
        stats: JSON.parse(c.dataset.stats!),
      }
    }, id)
    if (errors.length) throw Error(errors.join('\n'))
    console.log(JSON.stringify(result))
  }
} finally {
  await browser?.close()
  server.close()
}
