import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests run against built apps. Postgres, Redis and Piston (with
 * Python installed) must be running, and migrations applied. Build the web app
 * with NEXT_PUBLIC_E2E=1, which exposes the `window.__pairprep` test handle.
 */
const env = {
  DATABASE_URL:
    process.env.DATABASE_URL ?? 'postgresql://pairprep:pairprep@localhost:5432/pairprep',
  REDIS_URL: process.env.REDIS_URL ?? 'redis://localhost:6379',
  TOKEN_SECRET: process.env.TOKEN_SECRET ?? 'e2e-token-secret-0123456789abcdef',
  WEB_ORIGIN: 'http://localhost:3000',
  PISTON_URL: process.env.PISTON_URL ?? 'http://localhost:2000',
  NEXT_TELEMETRY_DISABLED: '1',
  ROOM_IDLE_MS: '1000',
  MAX_ROOM_BYTES: '2000000',
  // The suite creates many rooms from one address.
  ROOMS_PER_MINUTE: '1000',
};

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:3000',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'node dist/main.js',
      cwd: '../api',
      url: 'http://localhost:4000/health',
      env,
      reuseExistingServer: !process.env.CI,
    },
    {
      command: 'node dist/main.js',
      cwd: '../realtime',
      url: 'http://localhost:1234/health',
      env,
      reuseExistingServer: !process.env.CI,
    },
    {
      command: 'pnpm start',
      url: 'http://localhost:3000',
      env,
      reuseExistingServer: !process.env.CI,
    },
  ],
});
