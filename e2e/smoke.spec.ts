import { expect, test } from '@playwright/test';
import { frame, shellAction, signIn, trackErrors } from './helpers';

const REMOTES = ['account', 'payments', 'shop', 'support'] as const;

test('the shell loads every remote from the runtime manifest', async ({ page }) => {
  const errors = trackErrors(page);
  await signIn(page);

  await expect(page.getByRole('heading', { level: 1, name: /, Alex$/ })).toBeVisible();
  for (const name of REMOTES) await expect(frame(page, name)).toHaveAttribute('data-status', 'loaded');

  // Each remote rendered its own content (three React, one Vue through the mount contract).
  await expect(frame(page, 'account').getByRole('heading', { name: 'Breeze plan' })).toBeVisible();
  await expect(frame(page, 'payments').getByText('Balance due')).toBeVisible();
  await expect(frame(page, 'shop').getByRole('heading', { name: 'Shop' })).toBeVisible();
  await expect(frame(page, 'support').locator('[data-framework="vue"]').getByRole('heading', { name: 'Need a hand?' })).toBeVisible();

  // Versions come from each remote's own mf-manifest.json.
  for (const name of REMOTES) await expect(frame(page, name)).toHaveAttribute('data-version', /^\d+\.\d+\.\d+$/);

  // No horizontal overflow at this viewport.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);

  expect(errors).toEqual([]);
});

test('every remote route renders', async ({ page }) => {
  const errors = trackErrors(page);
  await signIn(page, '/account');
  await expect(page.getByRole('heading', { level: 1, name: 'Account' })).toBeVisible();
  for (const [path, heading] of [
    ['/payments', 'Payments'],
    ['/shop', 'Shop'],
    ['/support', 'Support'],
  ] as const) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test('a remote outage shows the fallback and the rest of the page keeps working', async ({ page }) => {
  await signIn(page);
  await page.goto('/?outage=payments');

  const fallback = frame(page, 'payments');
  await expect(fallback.getByRole('heading', { name: 'Payments is temporarily unavailable' })).toBeVisible();
  await expect(fallback).toHaveAttribute('data-status', 'failed');
  for (const name of ['account', 'shop', 'support']) await expect(frame(page, name)).toHaveAttribute('data-status', 'loaded');

  // Retry while the outage is still on: still the fallback, no crash.
  await fallback.getByRole('button', { name: 'Retry' }).click();
  await expect(fallback.getByRole('heading', { name: 'Payments is temporarily unavailable' })).toBeVisible();

  // Recover without reloading the shell.
  await fallback.getByRole('button', { name: 'End simulated outage' }).click();
  await expect(fallback).toHaveAttribute('data-status', 'loaded');
  await expect(fallback.getByText('Balance due')).toBeVisible();
});

test('the outage toggle in Demo controls blocks one remote', async ({ page }) => {
  await signIn(page, '/payments');
  await expect(page.getByRole('heading', { level: 1, name: 'Payments' })).toBeVisible();
  await shellAction(page, 'Demo controls');
  await page.getByRole('switch', { name: 'Block Payments' }).click();
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('heading', { name: 'Payments is temporarily unavailable' })).toBeVisible();
  await page.getByRole('button', { name: 'End simulated outage' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Payments' })).toBeVisible();
});

test('events cross remotes: a payment flips the shell badge from Due to Paid', async ({ page }) => {
  // Sam owes $35 and their saved card always declines: the full failure-then-recovery path.
  await signIn(page, '/payments', 'Sam Rivera');
  await expect(page.locator('.nav-badge--warn').first()).toHaveText('Due');

  await page.getByRole('button', { name: 'Pay now' }).click();
  const pay = page.getByRole('dialog', { name: 'Make a payment' });
  await pay.getByRole('button', { name: /^Pay \$/ }).click();
  await expect(pay.getByText(/declined/i)).toBeVisible();
  await pay.getByRole('button', { name: 'Cancel' }).click();

  // Add a test card: it is tokenized in the browser and only the token reaches the API.
  await page.getByRole('button', { name: 'Manage cards' }).click();
  const cards = page.getByRole('dialog', { name: 'Manage cards' });
  await cards.getByLabel('Card number').fill('4242 4242 4242 4242');
  await cards.getByLabel('Expiry').fill('09/30');
  await cards.getByLabel('Security code').fill('123');
  await cards.getByRole('button', { name: 'Save card' }).click();
  await expect(cards.getByText('Visa •••• 4242')).toBeVisible();
  await cards.getByRole('button', { name: 'Done' }).click();

  await page.getByRole('button', { name: 'Pay now' }).click();
  await pay.getByRole('button', { name: /^Pay \$/ }).click();
  await expect(page.getByRole('status').getByText(/Payment of .* received/)).toBeVisible();
  await expect(page.locator('.nav-badge--ok').first()).toHaveText('Paid');
});

test('events cross remotes: a plan change in Shop updates Account', async ({ page }) => {
  await signIn(page, '/shop?tab=plans');
  await page.getByRole('button', { name: 'Switch to Gale' }).click();
  await page.getByRole('dialog', { name: 'Switch to Gale?' }).getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByRole('status').getByText('You’re now on Gale.')).toBeVisible();
  await page.goto('/account');
  await expect(page.getByRole('heading', { level: 2, name: 'Gale' })).toBeVisible();
});

test('phone upgrade: eligibility, device, trade-in, financing, then live order tracking', async ({ page }) => {
  await signIn(page, '/shop?tab=upgrade');
  await page.getByRole('button', { name: 'Start upgrade' }).click();
  await page.getByRole('radiogroup', { name: 'Phones' }).getByRole('radio').first().check();
  await page.getByRole('button', { name: 'Continue' }).click();

  await page.getByLabel('Your phone').selectOption({ index: 1 });
  await page.getByRole('button', { name: 'Get my quote' }).click();
  await expect(page.getByText(/Trade-in credit: \$/)).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();

  await expect(page.getByText(/\/mo for 24 months/)).toBeVisible();
  await page.getByRole('radio', { name: /Pick up in store/ }).check();
  await page.getByRole('radiogroup', { name: 'Store' }).getByRole('radio').first().check();
  await page.getByRole('button', { name: 'Place order' }).click();

  const tracking = page.getByRole('list', { name: 'Device order tracking' });
  await expect(tracking).toBeVisible();
  await expect(tracking.getByText('Ready for pickup')).toBeVisible();
  // The mock warehouse moves the order along; the remote polls until the API says it is terminal.
  await expect(tracking.locator('li.is-done')).toHaveCount(2, { timeout: 15_000 });
});

test('a customer with no line sees empty states, not errors', async ({ page }) => {
  const errors = trackErrors(page);
  await signIn(page, '/', 'Jo Park');
  for (const name of ['account', 'payments', 'shop', 'support']) await expect(frame(page, name)).toHaveAttribute('data-status', 'loaded');
  await expect(frame(page, 'account').getByText('No active line yet')).toBeVisible();
  expect(errors).toEqual([]);
});

test('the inspector outlines each remote', async ({ page }) => {
  await signIn(page);
  await expect(frame(page, 'support')).toHaveAttribute('data-status', 'loaded');
  await page.keyboard.press('Alt+Shift+KeyI');
  const panel = page.getByRole('complementary', { name: 'Micro-frontend inspector' });
  await expect(panel).toBeVisible();
  await expect(frame(page, 'account').locator('.mfe-label')).toContainText('Team Orbit');
  await expect(frame(page, 'support').locator('.mfe-label')).toContainText('Vue 3');
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
});

test('the command palette jumps between sections from the keyboard', async ({ page }) => {
  await signIn(page);
  await expect(page.getByRole('heading', { level: 1, name: /, Alex$/ })).toBeVisible();
  await page.keyboard.press('ControlOrMeta+KeyK');
  const palette = page.getByRole('dialog', { name: 'Command palette' });
  await expect(palette).toBeVisible();
  await palette.getByRole('combobox').fill('bill');
  await expect(palette.getByRole('option', { name: /Payments/ })).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Enter');
  await expect(palette).toBeHidden();
  await expect(page).toHaveURL(/\/payments$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Payments' })).toBeVisible();
});
