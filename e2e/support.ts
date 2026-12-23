import { readFile } from 'node:fs/promises';
import { PrismaClient } from '@prisma/client';
import { expect, test, type Page } from '@playwright/test';
import { browserDatabaseUrl } from './settings';

export { apiBase, nurse, student } from './settings';
export const prisma = new PrismaClient({ datasourceUrl: browserDatabaseUrl() });

test.afterAll(async () => {
  await prisma.$disconnect();
});

export async function login(page: Page, account: { email: string; password: string }) {
  await page.goto('/login');
  await page.getByLabel('Email', { exact: true }).fill(account.email);
  await page.getByLabel('Password', { exact: true }).fill(account.password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

export async function waitForMail(email: string, label = 'Verification URL') {
  const file = process.env.BROWSER_MAIL_LOG;
  if (!file) throw new Error('Browser mail capture is not configured.');
  let url: string | undefined;
  await expect.poll(async () => {
    let text: string;
    try {
      text = await readFile(file, 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
      throw error;
    }
    // Drop an incomplete last line if the API is still writing it.
    for (const line of text.split('\n').slice(0, -1)) {
      const mail = JSON.parse(line) as { email: string; label: string; url: string };
      if (mail.email === email && mail.label === label) url = mail.url;
    }
    return !!url;
  }, { message: `Wait for ${label} for ${email}` }).toBe(true);
  return url!;
}
