import { defineConfig, devices } from '@playwright/test';

/**
 * Smoke tests run against production builds served by `rsbuild preview` (run `pnpm build` first),
 * so they exercise the real mf-manifest.json → remoteEntry → chunk path, not the dev server.
 * PW_CHANNEL=chrome uses an installed Google Chrome instead of Playwright's bundled Chromium.
 */
const apps = [
  { name: 'shell', port: 3000 },
  { name: 'account', port: 3001 },
  { name: 'payments', port: 3002 },
  { name: 'shop', port: 3003 },
  { name: 'support', port: 3004 },
];

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:3000',
    channel: process.env.PW_CHANNEL || undefined,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'mobile', use: { ...devices['Pixel 7'], viewport: { width: 375, height: 812 } } },
  ],
  webServer: apps.map(({ name, port }) => ({
    command: `pnpm --filter @nimbus/${name} preview`,
    url: name === 'shell' ? `http://localhost:${port}/` : `http://localhost:${port}/mf-manifest.json`,
    reuseExistingServer: true,
    timeout: 60_000,
  })),
});
