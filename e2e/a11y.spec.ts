import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { signIn } from './helpers';

const scan = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();

for (const theme of ['dark', 'light'] as const) {
  test(`no WCAG A/AA violations on any route (${theme})`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem('nimbus.theme', t), theme);
    await page.goto('/signin?mock');
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
    expect((await scan(page)).violations).toEqual([]);

    await signIn(page);
    for (const [path, heading] of [
      ['/', /, Alex$/],
      ['/account', 'Account'],
      ['/payments', 'Payments'],
      ['/shop', 'Shop'],
      ['/support', 'Support'],
    ] as const) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
      await page.waitForLoadState('networkidle');
      const { violations } = await scan(page);
      expect(violations.map((v) => `${path} ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
    }
  });
}
