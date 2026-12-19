import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'
const root = resolve('apps/website')
const cors = { origin: [/^null$/, /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/] }
export default defineConfig({
  root,
  base: './',
  plugins: [
    react(),
    {
      name: 'static-csp',
      apply: 'build',
      transformIndexHtml(html, ctx) {
        const demo = ctx.filename.endsWith('demo.html')
        const policy = [
          "default-src 'none'",
          "script-src 'self'" + (demo ? " 'wasm-unsafe-eval'" : ''),
          "style-src 'self' 'unsafe-inline'",
          "font-src 'self'",
          "img-src 'self' data: blob:",
          'connect-src ' + (demo ? "'none'" : "'self'"),
          'frame-src ' + (demo ? "'none'" : "'self'"),
          "base-uri 'none'",
          "form-action 'none'",
        ].join('; ')
        return html.replace(
          '<head>',
          '<head><meta http-equiv="Content-Security-Policy" content="' + policy + '">',
        )
      },
    },
  ],
  server: { cors, strictPort: true },
  preview: { cors, strictPort: true },
  build: {
    target: 'es2022',
    outDir: resolve('dist'),
    emptyOutDir: true,
    rolldownOptions: { input: { index: resolve(root, 'index.html'), demo: resolve(root, 'demo.html') } },
  },
})
