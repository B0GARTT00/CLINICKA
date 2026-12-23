import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getMyCertificates, type MedicalCertificate } from '../services/api';
import { MyCertificatesPage } from './MyCertificatesPage';

const certificate: MedicalCertificate = {
  id: 'cert-1',
  certificateNumber: 'CLN-2026-CERT1',
  type: 'FITNESS_FOR_SCHOOL',
  purpose: 'School attendance',
  issuedAt: '2026-12-01T00:00:00.000Z',
  validUntil: '2026-12-10T00:00:00.000Z',
  status: 'ACTIVE',
  issuedBy: { displayName: 'Dr. Reyes' },
  physicianName: 'Dr. Reyes',
  findings: 'Fit for class',
  patient: { id: 'patient-1', patientNumber: 'CLN-2026-00042', firstName: 'Ana', lastName: 'Santos', type: 'STUDENT' },
};

vi.mock('../services/api', () => ({
  getMyCertificates: vi.fn(),
}));

const pdf = vi.hoisted(() => ({
  capture: vi.fn(),
  addImage: vi.fn(),
  addPage: vi.fn(),
  save: vi.fn(),
}));
vi.mock('html2canvas-pro', () => ({ default: pdf.capture }));
vi.mock('jspdf', () => ({
  jsPDF: vi.fn(function () {
    return { internal: { pageSize: { getWidth: () => 210, getHeight: () => 297 } }, addImage: pdf.addImage, addPage: pdf.addPage, save: pdf.save };
  }),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function renderPage() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MyCertificatesPage />
    </QueryClientProvider>,
  );
}

describe('MyCertificatesPage', () => {
  it('shows self-service status and expiration for the signed-in patient', async () => {
    vi.mocked(getMyCertificates).mockResolvedValue([certificate]);
    renderPage();
    expect(await screen.findByText('FITNESS FOR SCHOOL')).toBeInTheDocument();
    expect(screen.getByText('Expired')).toBeInTheDocument();
    expect(screen.getByText(/Expired 12\/10\/2026/)).toBeInTheDocument();
    expect(screen.getByText(/This certificate is past its validity date/)).toBeInTheDocument();
  });

  it('lets the patient preview, download, and print a sent certificate', async () => {
    vi.mocked(getMyCertificates).mockResolvedValue([{ ...certificate, validUntil: '2027-06-01T00:00:00.000Z' }]);
    renderPage();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'View / print' }));
    expect(await screen.findByText('Certificate preview')).toBeInTheDocument();
    expect(screen.getByText('PATIENT')).toBeInTheDocument();
    expect(screen.getByText('ISSUER')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Download PDF' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Print certificate' })).toBeInTheDocument();
  });

  it('downloads the open certificate as a PDF named after its certificate number', async () => {
    vi.mocked(getMyCertificates).mockResolvedValue([{ ...certificate, validUntil: '2027-06-01T00:00:00.000Z' }]);
    // A capture 1.5 A4 pages tall, so the PDF needs a second page.
    pdf.capture.mockResolvedValue({ width: 1588, height: 3369, toDataURL: () => 'data:image/png;base64,AAAA' });
    renderPage();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'View / print' }));
    await user.click(await screen.findByRole('button', { name: 'Download PDF' }));
    await waitFor(() => expect(pdf.save).toHaveBeenCalledWith('CLN-2026-CERT1.pdf'));
    expect(pdf.capture).toHaveBeenCalledWith(document.getElementById('certificate-print'), expect.objectContaining({ scale: 2 }));
    expect(pdf.addImage).toHaveBeenCalledTimes(2);
    expect(pdf.addPage).toHaveBeenCalledTimes(1);
  });

  it('keeps a slightly long certificate on a single page', async () => {
    vi.mocked(getMyCertificates).mockResolvedValue([{ ...certificate, validUntil: '2027-06-01T00:00:00.000Z' }]);
    // 7% taller than A4 at full width.
    pdf.capture.mockResolvedValue({ width: 1588, height: 2402, toDataURL: () => 'data:image/jpeg;base64,AAAA' });
    renderPage();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'View / print' }));
    await user.click(await screen.findByRole('button', { name: 'Download PDF' }));
    await waitFor(() => expect(pdf.save).toHaveBeenCalled());
    expect(pdf.addPage).not.toHaveBeenCalled();
    expect(pdf.addImage).toHaveBeenCalledTimes(1);
    const [, , x, y, width, height] = pdf.addImage.mock.calls[0];
    expect(height).toBe(297);
    expect(width).toBeLessThan(210);
    expect(x).toBeCloseTo((210 - width) / 2);
    expect(y).toBe(0);
  });

  it('tells the patient when the PDF could not be created', async () => {
    vi.mocked(getMyCertificates).mockResolvedValue([{ ...certificate, validUntil: '2027-06-01T00:00:00.000Z' }]);
    pdf.capture.mockRejectedValue(new Error('capture failed'));
    renderPage();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'View / print' }));
    await user.click(await screen.findByRole('button', { name: 'Download PDF' }));
    expect(await screen.findByText(/Unable to create the PDF/)).toBeInTheDocument();
    expect(pdf.save).not.toHaveBeenCalled();
  });
});
