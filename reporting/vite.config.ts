/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  // Demo build: synthetic data, no Firebase, no sign-in (for local development and screenshots only).
  resolve: { alias: mode === 'demo' ? [{ find: /^(.*)\/data\/source$/, replacement: '$1/data/demoSource' }] : [] },
  build: { chunkSizeWarningLimit: 1500 },
  test: { include: ['tests/**/*.test.ts'] },
}))
