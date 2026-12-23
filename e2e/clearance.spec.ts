import { readFile } from 'node:fs/promises';
import { expect, type Page } from '@playwright/test';
import { evidenceFile, test } from './clearance-fixtures';
import { apiBase, login, nurse, prisma, student } from './support';

function card(page: Page, heading: string) {
  return page.getByRole('main').locator('.MuiCard-root').filter({
    has: page.getByRole('heading', { name: heading, exact: true }),
  });
}

test('uploads student evidence, downloads the original bytes, and persists the nurse clearance', async ({
  page, browser, baseURL, clearanceFixture,
}, testInfo) => {
  const { clearanceWhere, requirementId, requirementName } = clearanceFixture;
  const remarks = 'Laboratory result verified; cleared for internship.';
  const reviewNote = 'Checked the original laboratory image.';

  await test.step('Start a student draft and upload the required file', async () => {
    await login(page, student);
    await page.goto('/clearances');
    await expect(page.getByRole('heading', { name: 'Request medical clearance' })).toBeVisible();
    await page.getByRole('combobox', { name: /Clearance purpose/i }).click();
    await page.getByRole('option', { name: 'OJT / internship', exact: true }).click();
    await page.getByRole('button', { name: 'Start application' }).click();
    await expect(card(page, 'My requests').getByText('Incomplete', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Submit for review' })).toBeDisabled();

    await page.goto('/requirements/submissions');
    await page.getByRole('combobox', { name: /^Requirement\b/i }).click();
    await page.getByRole('option', { name: requirementName, exact: true }).click();
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByRole('button', { name: 'Choose evidence file' }).click(),
    ]);
    await chooser.setFiles(evidenceFile);
    await expect(page.getByRole('button', { name: evidenceFile.name })).toBeVisible();
    await page.getByRole('button', { name: 'Submit evidence', exact: true }).click();
    const tracking = card(page, 'Submission tracking');
    await expect(tracking.getByText(requirementName, { exact: false })).toBeVisible();
    await expect(tracking.getByText('Submitted', { exact: true })).toBeVisible();
    await expect(tracking.getByRole('button', { name: 'Verify', exact: true })).toHaveCount(0);

    const submission = await prisma.requirementSubmission.findUniqueOrThrow({
      where: { requirementId_patientId: { requirementId, patientId: clearanceWhere.patientId } },
      include: { document: true },
    });
    expect(submission).toMatchObject({
      status: 'SUBMITTED',
      document: {
        filename: evidenceFile.name,
        mimeType: evidenceFile.mimeType,
        sizeBytes: evidenceFile.buffer.length,
        isPrivate: true,
      },
    });

    await page.goto('/clearances');
    await page.getByRole('button', { name: 'Submit for review' }).click();
    await expect(card(page, 'My requests').getByText('For Review', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Approve clearance' })).toHaveCount(0);
  });

  const nurseContext = await browser.newContext({ baseURL, acceptDownloads: true });
  try {
    const nursePage = await nurseContext.newPage();
    await test.step('Download and verify the evidence, then approve as the nurse', async () => {
      await login(nursePage, nurse);
      await nursePage.goto('/clearances');
      const request = card(nursePage, 'Browser Student').filter({ hasText: 'E2E-STUDENT' });
      await expect(request.getByText('For Review', { exact: true })).toBeVisible();
      await expect(request.getByText(requirementName, { exact: true })).toBeVisible();

      await request.getByRole('button', { name: 'View evidence' }).click();
      const preview = nursePage.getByRole('dialog', { name: evidenceFile.name });
      const image = preview.getByRole('img', { name: evidenceFile.name });
      await expect(image).toBeVisible();
      await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1);
      const [download] = await Promise.all([
        nursePage.waitForEvent('download'),
        preview.getByRole('button', { name: 'Download copy' }).click(),
      ]);
      expect(download.suggestedFilename()).toBe(evidenceFile.name);
      const downloadedPath = testInfo.outputPath(evidenceFile.name);
      await download.saveAs(downloadedPath);
      expect(await readFile(downloadedPath)).toEqual(evidenceFile.buffer);
      await preview.getByRole('button', { name: 'Close dialog' }).click();

      await request.getByRole('textbox', { name: /Review notes/i }).fill(reviewNote);
      await request.getByRole('button', { name: 'Verify', exact: true }).click();
      await expect(request.getByText('Verified', { exact: true })).toBeVisible();
      await request.getByRole('textbox', { name: 'Clearance remarks' }).fill(remarks);
      await request.getByRole('button', { name: 'Approve clearance' }).click();
      await expect(request.getByText('Cleared', { exact: true })).toBeVisible();
      await nursePage.reload();
      await expect(request.getByText('Cleared', { exact: true })).toBeVisible();
    });
  } finally {
    await nurseContext.close();
  }

  await test.step('Confirm the student and database show the persisted approval', async () => {
    await page.reload();
    const requests = card(page, 'My requests');
    await expect(requests.getByText('OJT', { exact: true })).toBeVisible();
    await expect(requests.getByText('Cleared', { exact: true })).toBeVisible();
    await expect(requests.getByText(`Clinic remarks: ${remarks}`, { exact: true })).toBeVisible();

    const [clearance, reviewer] = await Promise.all([
      prisma.clearance.findFirstOrThrow({ where: clearanceWhere }),
      prisma.user.findUniqueOrThrow({ where: { email: nurse.email }, select: { id: true } }),
    ]);
    expect(clearance).toMatchObject({
      status: 'CLEARED',
      remarks,
      issuedById: reviewer.id,
      issuedAt: expect.any(Date),
    });
  });
});

test('keeps the nurse configuration route and clearance queue unavailable to students', async ({ page }) => {
  await login(page, student);
  await page.goto('/requirements/configuration');
  await expect(page.getByRole('alert').filter({ hasText: 'You don’t have access to this page.' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Create requirement' })).toHaveCount(0);

  const accessToken = await page.evaluate(() => localStorage.getItem('clinicka.accessToken'));
  expect(accessToken).toBeTruthy();
  const headers = { Authorization: `Bearer ${accessToken}` };
  const mine = await page.request.get(`${apiBase}/clearances/mine`, { headers });
  await expect(mine).toBeOK();
  const queue = await page.request.get(`${apiBase}/clearances`, { headers });
  expect(queue.status()).toBe(403);
  expect(await queue.json()).toMatchObject({ code: 'PERMISSION_DENIED' });
});
