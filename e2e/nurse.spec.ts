import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { login, nurse, prisma } from './support';

const patientNumber = 'E2E-STUDENT';
const patientName = 'Browser Student';

async function sharedPatientId() {
  const patient = await prisma.patient.findUniqueOrThrow({
    where: { patientNumber },
    select: { id: true },
  });
  return patient.id;
}

function openSection(page: Page, name: string) {
  return page.getByRole('navigation').getByRole('link', { name, exact: true }).click();
}

function patientRow(page: Page) {
  return page.getByRole('row').filter({
    has: page.getByRole('cell', { name: patientNumber, exact: true }),
  });
}

function searchPatients(page: Page) {
  return page.getByPlaceholder('Search name, patient number, student ID, or employee ID');
}

// Appointment and active-visit lists render each entry as a card row, not a table row.
function actionRow(page: Page, detail: string) {
  return page.getByText(detail).locator('xpath=ancestor::div[.//button][1]');
}

test.beforeEach(async ({ page }) => {
  await login(page, nurse);
});

test('nurse approves and confirms an appointment, checks in, and reopens its linked visit', async ({ page }) => {
  const patientId = await sharedPatientId();
  const purpose = `Nurse appointment handoff ${randomUUID()}`;
  const todayInManila = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date());
  await prisma.appointment.create({
    data: { patientId, purpose, scheduledAt: new Date(`${todayInManila}T12:00:00+08:00`) },
  });

  await openSection(page, 'Appointments');
  await expect(page.getByRole('heading', { name: "Today's appointments" })).toBeVisible();
  const appointment = actionRow(page, `${patientNumber} · ${purpose}`);
  await expect(appointment.getByText(patientName, { exact: true })).toBeVisible();
  await expect(appointment.getByText('Pending', { exact: true })).toBeVisible();

  await appointment.getByRole('button', { name: 'Approve', exact: true }).click();
  await expect(appointment.getByText('Approved', { exact: true })).toBeVisible();
  await appointment.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(appointment.getByText('Confirmed', { exact: true })).toBeVisible();
  await appointment.getByRole('button', { name: 'Check in & open visit', exact: true }).click();

  await expect(page).toHaveURL(/\/clinic\/visits\/[^/]+$/);
  await expect(page.getByRole('heading', { name: 'Clinic visit', exact: true })).toBeVisible();
  await expect(page.getByText(purpose)).toBeVisible();
  await expect(page.getByText(patientNumber, { exact: true })).toBeVisible();
  const visitUrl = page.url();

  await page.getByRole('button', { name: 'Appointments', exact: true }).click();
  await expect(page).toHaveURL('/appointments');
  await page.reload();
  await expect(appointment.getByText('Checked in', { exact: true })).toBeVisible();
  await expect(appointment.getByRole('button', { name: 'Check in & open visit' })).toHaveCount(0);
  await appointment.getByRole('button', { name: 'Open visit', exact: true }).click();
  await expect(page).toHaveURL(visitUrl);
  await expect(page.getByText(purpose)).toBeVisible();
});

test('nurse searches by patient number and opens the matching clinical record', async ({ page }) => {
  const patientId = await sharedPatientId();
  await openSection(page, 'Patients');

  await searchPatients(page).fill(`No patient ${randomUUID()}`);
  await expect(page.getByText('No patients found', { exact: true })).toBeVisible();

  await searchPatients(page).fill(patientNumber);
  const matchingPatient = patientRow(page);
  await expect(matchingPatient.getByRole('link', { name: 'Student, Browser', exact: true })).toBeVisible();
  await expect(page.getByText('1 result', { exact: true })).toBeVisible();
  await matchingPatient.getByRole('button', { name: 'Clinical record', exact: true }).click();

  await expect(page).toHaveURL(`/patients/${patientId}`);
  await expect(page.getByRole('heading', { name: patientName, exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Encounter History', exact: true })).toBeVisible();
});

test('nurse records vital signs and a consultation, then completes the visit', async ({ page }) => {
  const patientId = await sharedPatientId();
  const chiefComplaint = `Documentation visit ${randomUUID()}`;
  const visit = await prisma.clinicVisit.create({
    data: { patientId, chiefComplaint },
  });
  const assessment = `Observed symptoms at clinic visit ${visit.id}`;
  const followUp = 'Return to the clinic for follow-up tomorrow.';

  await openSection(page, 'Clinic Visits');
  await actionRow(page, chiefComplaint).getByRole('button', { name: 'Open record', exact: true }).click();
  await expect(page).toHaveURL(`/clinic/visits/${visit.id}`);
  await expect(page.getByRole('heading', { name: 'Clinic visit', exact: true })).toBeVisible();

  await page.getByRole('spinbutton', { name: 'Temperature °C' }).fill('37.4');
  await page.getByRole('spinbutton', { name: 'Systolic BP' }).fill('118');
  await page.getByRole('spinbutton', { name: 'Diastolic BP' }).fill('76');
  await page.getByRole('spinbutton', { name: 'Pulse rate' }).fill('73');
  await page.getByRole('button', { name: 'Record vital signs', exact: true }).click();
  const savedVitals = page.getByText('37.4°C · 118/76 BP · 73 bpm');
  await expect(savedVitals).toBeVisible();

  await page.getByRole('textbox', { name: 'Subjective notes' }).fill('Patient reports feeling tired.');
  await page.getByRole('textbox', { name: 'Assessment / consultation notes' }).fill(assessment);
  await page.getByRole('textbox', { name: 'Follow-up instructions' }).fill(followUp);
  await page.getByRole('button', { name: 'Save consultation', exact: true }).click();
  await expect(page.getByText('In Consultation', { exact: true })).toBeVisible();
  await expect(page.getByText(assessment, { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Complete visit', exact: true }).click();
  const readOnly = page.getByText('This visit is complete and is now read-only.', { exact: true });
  await expect(readOnly).toBeVisible();

  await page.reload();
  await expect(readOnly).toBeVisible();
  await expect(page.getByText('Completed', { exact: true })).toBeVisible();
  await expect(savedVitals).toBeVisible();
  await expect(page.getByText(assessment, { exact: true })).toBeVisible();
  await expect(page.getByText(`Follow-up: ${followUp}`, { exact: true })).toBeVisible();
  await expect(page.getByRole('spinbutton', { name: 'Temperature °C' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Save consultation', exact: true })).toHaveCount(0);
});

test('nurse dispenses a prescribed batch and sees the persisted visit and stock movement', async ({ page }) => {
  const patientId = await sharedPatientId();
  const suffix = randomUUID().slice(0, 8);
  const medicineName = `Browser medicine ${suffix}`;
  const batchNumber = `BROWSER-${suffix}`;
  const complaint = `Prescription pickup ${suffix}`;
  const startingStock = 10;
  const dispensedQuantity = 2;
  const expiresAt = new Date(Date.now() + 180 * 24 * 60 * 60 * 1000);

  // The consultation form does not capture prescription quantity; seed a
  // quantified prescription to exercise the real dispensing reconciliation.
  const [visit] = await prisma.$transaction([
    prisma.clinicVisit.create({
      data: {
        patientId,
        chiefComplaint: complaint,
        status: 'IN_CONSULTATION',
        consultations: {
          create: {
            assessment: 'Browser dispensing fixture',
            prescriptions: {
              create: {
                items: {
                  create: { medicineName, dosage: '1 tablet', frequency: 'Daily', quantity: dispensedQuantity },
                },
              },
            },
          },
        },
      },
    }),
    prisma.medicine.create({
      data: {
        name: medicineName,
        dosageForm: 'Tablet',
        unit: 'tablet',
        batches: {
          create: {
            batchNumber,
            expiresAt,
            quantity: startingStock,
            transactions: { create: { type: 'STOCK_IN', quantity: startingStock } },
          },
        },
      },
    }),
  ]);

  await openSection(page, 'Dispensing');
  await expect(page.getByRole('heading', { name: 'Medicine dispensing' })).toBeVisible();
  const selectVisit = async () => {
    await page.getByPlaceholder('Search name or patient ID').fill(patientNumber);
    await page.getByRole('option').filter({ hasText: patientNumber }).click();
    await page.getByRole('combobox', { name: /^Clinic visit/ }).click();
    await page.getByRole('option').filter({ hasText: complaint }).click();
  };
  const medicineBatch = page.getByRole('combobox', { name: /^Medicine batch/ });
  const batchOption = (stock: number) => page.getByRole('option', {
    name: `${medicineName} · ${batchNumber} · ${stock} tablets`,
    exact: true,
  });
  const dispense = page.getByRole('button', { name: 'Dispense', exact: true });

  await selectVisit();
  await medicineBatch.click();
  await batchOption(startingStock).click();
  await page.getByRole('spinbutton', { name: 'Quantity' }).fill(String(dispensedQuantity));
  await page.getByRole('textbox', { name: 'Instructions' }).fill('After meals');
  await dispense.click();

  const historyEntry = page.getByText(
    `${patientNumber} · Visit ${visit.id.slice(0, 8)} · ${medicineName} x${dispensedQuantity}`,
    { exact: true },
  );
  await expect(historyEntry).toBeVisible();
  await page.reload();
  await expect(historyEntry).toBeVisible();

  // There is stock left, but the visit's prescribed quantity was exhausted.
  await selectVisit();
  await medicineBatch.click();
  await batchOption(startingStock - dispensedQuantity).click();
  await dispense.click();
  await expect(page.getByRole('alert').filter({ hasText: `exceeds prescribed ${dispensedQuantity}` })).toBeVisible();
  await expect(historyEntry).toHaveCount(1);

  await openSection(page, 'Transactions');
  const movement = page.getByRole('row')
    .filter({ has: page.getByRole('cell', { name: batchNumber, exact: true }) })
    .filter({ has: page.getByRole('cell', { name: 'Dispensed', exact: true }) });
  await expect(movement).toHaveCount(1);
  await expect(movement).toContainText(/−\s*2 tablet/);
  await expect(movement).toContainText(`Dispensed to ${patientNumber}`);
});
