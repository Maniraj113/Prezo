import { defineConfig } from 'vitest/config'

// Own config so the service never inherits the host app's test setup.
export default defineConfig({
  test: { environment: 'node', include: ['test/**/*.test.ts'] },
})
