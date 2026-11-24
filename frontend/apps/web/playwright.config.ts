import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests run the real web app against the real API, with a separate database (nebriqo_e2e) and Redis number,
 * seeded with the example personas before the run.
 */
const E2E_ENV = {
  NODE_ENV: 'test',
  DATABASE_URL: process.env.E2E_DATABASE_URL ?? 'postgresql://nebriqo:nebriqo@localhost:5432/nebriqo_e2e?schema=public',
  REDIS_URL: process.env.E2E_REDIS_URL ?? 'redis://localhost:6379/14',
  JWT_ACCESS_SECRET: 'e2e-access-secret-e2e-access-secret-0001',
  REFRESH_PEPPER: 'e2e-refresh-pepper-e2e-refresh-pepper-01',
  OTP_PEPPER: 'e2e-otp-pepper-e2e-otp-pepper-e2e-otp-01',
  DEV_OTP_ENDPOINT: 'true',
  API_PORT: '4100',
  WEB_ORIGIN: 'http://localhost:3100',
};

export default defineConfig({
  testDir: './e2e',
  timeout: 45_000,
  expect: { timeout: 8_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list'], ['json', { outputFile: 'test-results/results.json' }], ['html', { open: 'never' }]],
  globalSetup: './e2e/global-setup.ts',
  use: { baseURL: 'http://localhost:3100', trace: 'retain-on-failure', screenshot: 'only-on-failure', locale: 'en-IN', timezoneId: 'Asia/Kolkata' },
  projects: [
    { name: 'phone', use: { ...devices['Pixel 7'], channel: 'chrome' } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel: 'chrome', viewport: { width: 1440, height: 900 } }, testMatch: /desktop|a11y|public/ },
  ],
  webServer: [
    { command: 'node ../api/dist/main.js', url: 'http://localhost:4100/v1/health', env: { ...E2E_ENV } as Record<string, string>, reuseExistingServer: false, timeout: 60_000, cwd: '.' },
    { command: 'npx next start -p 3100', url: 'http://localhost:3100', env: { API_URL: 'http://localhost:4100', NEXT_PUBLIC_FEATURE_PLANS: 'false' }, reuseExistingServer: false, timeout: 90_000 },
  ],
});
export { E2E_ENV };
