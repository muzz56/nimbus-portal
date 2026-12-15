// Captures README screenshots from the running preview servers (pnpm preview).
// Usage: node scripts/screenshots.mjs <name> [path] [--inspect] [--mobile|--tablet] [--outage=<remote>] [--light] [--full]
//                                     [--as="Sam Rivera"] [--signed-out]
//   e.g. node scripts/screenshots.mjs overview / --inspect
import { chromium } from '@playwright/test';

const [name = 'shot', path = '/', ...flags] = process.argv.slice(2);
const has = (f) => flags.includes(f);
const outage = flags.find((f) => f.startsWith('--outage='))?.split('=')[1];
const base = process.env.SHELL_URL ?? 'http://localhost:3000';
const mobile = has('--mobile');
const tablet = has('--tablet');

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || undefined });
const page = await browser.newPage({
  viewport: mobile ? { width: 375, height: 812 } : tablet ? { width: 768, height: 1024 } : { width: 1440, height: 900 },
  deviceScaleFactor: mobile ? 2 : 1,
  colorScheme: has('--light') ? 'light' : 'dark',
});
if (has('--light')) await page.addInitScript(() => localStorage.setItem('nimbus.theme', 'light'));

const who = flags.find((f) => f.startsWith('--as='))?.split('=')[1] ?? 'Alex Moreno';
if (has('--signed-out')) await page.goto(`${base}${path}`);
else {
  await page.goto(`${base}/signin?next=${encodeURIComponent(path)}`);
  await page.getByRole('button', { name: new RegExp(`^Continue as ${who}`) }).click();
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/signin'));
}
if (outage) await page.goto(`${base}${path}${path.includes('?') ? '&' : '?'}outage=${outage}`);
await page.waitForLoadState('networkidle');
// Wait for every remote to finish loading its data (no skeletons left), then let animations settle.
await page.waitForFunction(() => !document.querySelector('.nui-skeleton'), null, { timeout: 15_000 }).catch(() => {});
await page.waitForTimeout(800);
if (has('--inspect')) {
  await page.keyboard.press('Alt+Shift+KeyI');
  await page.getByRole('complementary', { name: 'Micro-frontend inspector' }).waitFor();
  await page.waitForTimeout(400);
}
await page.screenshot({ path: `docs/${name}.png`, fullPage: has('--full') });
console.log(`docs/${name}.png`);
await browser.close();
