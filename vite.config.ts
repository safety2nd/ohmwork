import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// The app is served from https://safety2nd.github.io/<REPO_NAME>/.
// Change this if the GitHub repository is named differently.
const REPO_NAME = 'ohmwork'

export default defineConfig({
  base: `/${REPO_NAME}/`,
  plugins: [react()],
  // KaTeX is only imported lazily (by the steps panel); pre-bundle it so the dev server doesn't
  // discover it late and reload the page.
  optimizeDeps: { include: ['katex'] },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
})
