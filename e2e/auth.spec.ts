import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { apiBase, login, nurse, student, waitForMail } from './support';

async function submitSignIn(page: Page, account: { email: string; password: string }) {
  await page.getByLabel('Email', { exact: true }).fill(account.email);
  await page.getByLabel('Password', { exact: true }).fill(account.password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

async function chooseOption(page: Page, field: string, option: string) {
  await page.getByRole('combobox', { name: field, exact: true }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
}

test('signs a nurse in through the browser and restores the session on reload', async ({ page }) => {
  await login(page, nurse);
  const handoff = page.getByRole('heading', { name: /today.s clinical handoff/i });
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(handoff).toBeVisible();

  await page.reload();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(handoff).toBeVisible();
});

test('registers a student, verifies the emailed link, and opens the new patient profile', async ({ page, context }) => {
  const id = randomUUID();
  const account = { email: `playwright.${id}@brokenshire.edu.ph`, password: 'StudentE2e!2026' };
  const studentId = `E2E-${id}`;

  await page.goto('/login');
  await page.getByRole('button', { name: 'Create an account', exact: true }).click();
  await page.getByLabel('Full name', { exact: true }).fill('Playwright Student');
  await chooseOption(page, 'Department', 'College of Nursing');
  await page.getByLabel('Student ID', { exact: true }).fill(studentId);
  await chooseOption(page, 'Program', 'BS in Nursing');
  await chooseOption(page, 'Year level', 'Year 1');
  await page.getByLabel('Email', { exact: true }).fill(account.email);
  await page.getByLabel('Password', { exact: true }).fill(account.password);
  await page.getByLabel('Confirm password', { exact: true }).fill(account.password);
  await page.getByRole('button', { name: 'Create account', exact: true }).click();

  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  await expect(dialog.getByText(account.email, { exact: true })).toBeVisible();

  // Keep the signup dialog open so the real email link can update it across tabs.
  const verificationTab = await context.newPage();
  await verificationTab.goto(new URL('/login', page.url()).href);
  await submitSignIn(verificationTab, account);
  await expect(verificationTab.getByRole('alert')).toContainText('Your account has not been verified yet');

  const verificationUrl = new URL(await waitForMail(account.email, 'Verification URL'));
  const verificationEndpoint = new URL(`${apiBase}/auth/verify-email`);
  expect(verificationUrl.origin).toBe(verificationEndpoint.origin);
  expect(verificationUrl.pathname).toBe(verificationEndpoint.pathname);
  await verificationTab.goto(verificationUrl.href);
  await expect(verificationTab.getByRole('heading', { name: 'Email verified' })).toBeVisible();
  await expect(dialog.getByRole('heading', { name: 'Email verified' })).toBeVisible();
  await verificationTab.close();

  await dialog.getByRole('button', { name: 'Continue to sign in' }).click();
  await submitSignIn(page, account);
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.goto('/my-profile');
  await expect(page.getByRole('heading', { name: 'My patient profile' })).toBeVisible();
  const profile = page.getByRole('main');
  await expect(profile.getByText(account.email, { exact: true })).toBeVisible();
  await expect(profile.getByText(studentId, { exact: true })).toBeVisible();
});

test('shows clinic-assisted recovery instructions when password-reset email is unavailable', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('link', { name: 'Forgot password?' }).click();
  await expect(page.getByRole('heading', { name: 'Forgot your password?' })).toBeVisible();
  await page.getByLabel('Institutional email', { exact: true }).fill(student.email);
  await page.getByRole('button', { name: 'View recovery instructions' }).click();
  await expect(page.getByRole('status')).toHaveText(
    'Password-reset email delivery is temporarily unavailable. Contact the clinic administrator for account recovery.',
  );
  await page.getByRole('link', { name: 'Return to sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
});
