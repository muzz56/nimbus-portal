import { expect, type Page } from '@playwright/test';

export type DemoUser = 'Alex Moreno' | 'Sam Rivera' | 'Jo Park';

/**
 * Two-step email-code sign-in, as a demo customer. Demo mode returns the code and prefills it.
 * `?mock` pins the tab to the in-browser mock (kept for the rest of the tab's session), so the suite never
 * writes to the live API; data-source.spec.ts covers live-or-mock picking.
 */
export async function signIn(page: Page, path = '/', who: DemoUser = 'Alex Moreno') {
  await page.goto(`/signin?mock&next=${encodeURIComponent(path)}`);
  await page.getByRole('button', { name: new RegExp(`^Continue as ${who}`) }).click();
  await expect(page.getByText(/Demo mode, so here it is/)).toBeVisible();
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).not.toHaveURL(/signin/);
}

/** Console errors and uncaught exceptions. */
export function trackErrors(page: Page) {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(err.message));
  return errors;
}

export const frame = (page: Page, name: string) => page.locator(`.mfe-frame[data-remote="${name}"]`);
