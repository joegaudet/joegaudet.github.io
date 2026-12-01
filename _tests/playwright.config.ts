import { defineConfig, devices } from '@playwright/test';

// Serves the repo root, the same layout that GitHub Pages publishes. Port 4174, so a manual
// server on 4173 (for Lighthouse and screenshots) does not get in the way.
export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.ts',
  use: { baseURL: 'http://127.0.0.1:4174' },
  webServer: {
    command: 'PORT=4174 node serve.mjs',
    url: 'http://127.0.0.1:4174/',
    // Never reuse: a server from another worktree on this port would serve other files.
    reuseExistingServer: false,
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
