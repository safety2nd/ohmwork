import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// The app is served from https://safety2nd.github.io/<REPO_NAME>/.
// Change this if the GitHub repository is named differently.
const REPO_NAME = 'electric'

export default defineConfig({
  base: `/${REPO_NAME}/`,
  plugins: [react()],
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
})
