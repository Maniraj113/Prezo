import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'node',
    globals: true,
    pool: 'forks',
    execArgv: ['--experimental-require-module'],
    setupFiles: ['./vitest.setup.ts'],
    exclude: ['**/node_modules/**', 'archive/**', 'services/**'],
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
})
