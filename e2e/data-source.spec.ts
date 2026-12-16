import { expect, test } from '@playwright/test';
import { frame, signIn, trackErrors } from './helpers';

// The shell checks <api>/health once at startup: live API when it answers, the in-browser mock otherwise.
// These tests stub /api/health so they never depend on (or write to) the live API.

test('?mock opens the offline demo and says so', async ({ page }) => {
  await page.goto('/signin?mock');
  const badge = page.locator('.signin__source');
  await expect(badge).toHaveText('Offline demo');
  await badge.click();
  const dialog = page.getByRole('dialog', { name: 'Offline demo' });
  await expect(dialog.getByText(/You opened the offline demo/)).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Use live data' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-api', 'mock');
});

test('falls back to the offline demo when the API health check fails, and sign-in still works', async ({ page }) => {
  const errors = trackErrors(page);
  await page.route('**/api/health', (route) => route.abort());
  await page.goto('/signin?next=%2Fpayments');
  await expect(page.locator('.signin__source')).toHaveText('Offline demo');
  await page.locator('.signin__source').click();
  const dialog = page.getByRole('dialog', { name: 'Offline demo' });
  await expect(dialog.getByText(/didn’t answer when this page loaded/)).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Try live data again' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Done' }).click();

  await page.getByRole('button', { name: /^Continue as Alex Moreno/ }).click();
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Payments' })).toBeVisible();
  await expect(frame(page, 'payments')).toHaveAttribute('data-status', 'loaded');
  // The failed health request is the only expected console noise.
  expect(errors.filter((e) => !/health|ERR_FAILED/.test(e))).toEqual([]);
});

test('a healthy API puts the tab on live data', async ({ page }) => {
  await page.route('**/api/health', (route) => route.fulfill({ json: { ok: true, database: true, demoMode: true } }));
  await page.goto('/signin');
  await expect(page.locator('.signin__source')).toHaveText('Live data');
  await expect(page.locator('html')).toHaveAttribute('data-api', 'live');
});

test('an ended demo session sends you back to sign in with an explanation', async ({ page }) => {
  await signIn(page, '/account');
  await expect(page.getByRole('heading', { level: 1, name: 'Account' })).toBeVisible();
  await page.getByRole('button', { name: 'Demo controls' }).click();
  await page.getByRole('button', { name: 'End my demo session' }).click();
  await expect(page).toHaveURL(/\/signin/);
  await expect(page.getByText('Your demo session ended')).toBeVisible();

  // Signing in again gives a fresh copy and returns to where you were.
  await page.getByRole('button', { name: /^Continue as Alex Moreno/ }).click();
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Account' })).toBeVisible();
});

test('the account page shows the phone on the line', async ({ page }) => {
  await signIn(page, '/account');
  const phone = frame(page, 'account').locator('[aria-label="Phone on this line"]');
  await expect(phone.getByText('Lumio One', { exact: true })).toBeVisible();
  await expect(phone.getByText('$20.80/mo · 22 left')).toBeVisible();
});

test('a promo code credits the balance once', async ({ page }) => {
  await signIn(page, '/payments');
  const code = page.getByLabel('Code', { exact: true });
  await code.fill('cloud9');
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByRole('status').getByText('CLOUD9 applied: $9.00 credit.')).toBeVisible();
  await expect(page.getByRole('list', { name: 'Applied promo codes' }).getByText('CLOUD9')).toBeVisible();

  await code.fill('CLOUD9');
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByText('You have already used CLOUD9 on this account.')).toBeVisible();
});
