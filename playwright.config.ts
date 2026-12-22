import { defineConfig, devices } from '@playwright/test';

// E2E tests run against the production Pages build (dist/) served by `vite preview`;
// standalone.spec.ts opens dist-standalone/index.html from file://.
// E2E_PORT (default 4173) lets parallel checkouts each serve their own build: with
// reuseExistingServer, a shared port would test another checkout's dist/.
const port = Number(process.env.E2E_PORT) || 4173;

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // CI: every core instead of the default half (its runners do nothing else meanwhile). The
  // saving there is unmeasured; go back to the default if tests start to time out.
  workers: process.env.CI ? '100%' : undefined,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${port}/`,
    // Tracing copies the page at every action, which more than doubles these tests' time (big
    // DOMs, many key presses), so only a retry (CI) records one. By hand: `--trace on`.
    trace: 'on-first-retry',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    // Serves the existing dist/; `pnpm test:e2e` builds first. Invoke vite directly:
    // a pnpm wrapper here leaves the server orphaned and Playwright hangs on exit.
    command: `vite preview --port ${port} --strictPort`,
    url: `http://localhost:${port}/`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
