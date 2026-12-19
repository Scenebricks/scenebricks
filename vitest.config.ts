import { defineConfig } from 'vitest/config'
export default defineConfig({
  test: { include: ['{modules,tests,packages}/**/*.test.ts'], testTimeout: 30000 },
})
