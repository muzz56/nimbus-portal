import { expect, test } from '@playwright/test';
import { signIn } from './helpers';

// Nimbus opens dark unless the visitor picked light before, even when the OS prefers light.
const PAGES = [
  ['shell', 'http://localhost:3000/signin?mock'],
  ['account', 'http://localhost:3001/'],
  ['payments', 'http://localhost:3002/'],
  ['shop', 'http://localhost:3003/'],
  ['support', 'http://localhost:3004/'],
] as const;

test.use({ colorScheme: 'light' });

for (const [name, url] of PAGES) {
  test(`${name} opens dark on a first visit, with no light first paint`, async ({ page }) => {
    // The theme must be set by an inline script at the top of <head>, before any stylesheet or app code.
    const html = await (await page.request.get(url)).text();
    const boot = html.indexOf("<script>(function(){var t='dark'");
    const firstAsset = html.search(/<script[^>]+src=|<link[^>]+rel="stylesheet"/);
    expect(boot).toBeGreaterThan(-1);
    expect(boot).toBeLessThan(firstAsset);

    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    // The canvas is already dark before the app's CSS arrives (the inline style paints <html>).
    const bg = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
    expect(bg).toBe('rgb(21, 19, 18)');
  });
}

test('the toggle saves the choice, and it survives a reload', async ({ page }) => {
  await signIn(page);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('button', { name: 'Switch to light theme' }).first().click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.getByRole('button', { name: 'Switch to dark theme' }).first().click();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});
