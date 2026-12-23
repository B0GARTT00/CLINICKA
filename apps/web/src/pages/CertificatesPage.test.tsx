import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createCertificate, getCertificates, revokeCertificate, type MedicalCertificate } from '../services/api';
import { CertificatesPage } from './CertificatesPage';

const issued: MedicalCertificate = {
  id: 'cert-1',
  certificateNumber: 'CLN-2026-CERT1',
  type: 'MEDICAL_CLEARANCE',
  purpose: 'School attendance',
  issuedAt: '2026-12-01T00:00:00.000Z',
  validUntil: '2027-01-15T00:00:00.000Z',
  findings: 'Fit for class',
  fitnessStatus: 'FIT',
  status: 'ACTIVE',
  sentAt: null,
  issuedBy: { displayName: 'Dr. Reyes' },
  patient: { id: 'patient-1', patientNumber: 'CLN-2026-00042', firstName: 'Ana', lastName: 'Santos', type: 'STUDENT' },
};

vi.mock('../services/api', () => ({
  getPatients: vi.fn().mockResolvedValue([
    { id: 'patient-1', patientNumber: 'CLN-2026-00042', type: 'STUDENT', firstName: 'Ana', lastName: 'Santos' },
  ]),
  getCertificates: vi.fn(),
  createCertificate: vi.fn(),
  sendCertificate: vi.fn(),
  revokeCertificate: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function renderPage() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
      <RouterProvider router={createMemoryRouter([{ path: '/', element: <CertificatesPage /> }])} />
    </QueryClientProvider>,
  );
}

describe('CertificatesPage', () => {
  it('shows certificate status, expiration, and issuer in history', async () => {
    vi.mocked(getCertificates).mockResolvedValue([issued]);
    renderPage();
    expect(await screen.findByText('Ana Santos')).toBeInTheDocument();
    expect(screen.getByText('Active')).toBeInTheDocument();
    expect(screen.getByText(/Valid until/)).toBeInTheDocument();
    expect(screen.getByText(/Issued by Dr. Reyes/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Correct' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Revoke' })).toBeInTheDocument();
  });

  it('previews patient information after a patient is selected', async () => {
    vi.mocked(getCertificates).mockResolvedValue([]);
    renderPage();
    const user = userEvent.setup();
    await user.click(await screen.findByPlaceholderText('Search name or patient ID'));
    await user.click(await screen.findByRole('option', { name: /Santos, Ana/ }));
    expect(await screen.findByText('Patient preview')).toBeInTheDocument();
    expect(screen.getByText('Ana Santos')).toBeInTheDocument();
  });

  it('revokes an active certificate with a reason', async () => {
    vi.mocked(getCertificates).mockResolvedValue([issued]);
    vi.mocked(revokeCertificate).mockResolvedValue({ ...issued, status: 'REVOKED', revokedReason: 'Issued in error' });
    renderPage();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Revoke' }));
    await user.type(screen.getByLabelText('Revocation reason'), 'Issued in error');
    await user.click(screen.getByRole('button', { name: 'Revoke certificate' }));
    await waitFor(() => expect(revokeCertificate).toHaveBeenCalledWith('cert-1', 'Issued in error'));
  });

  it('issues a correction for the same patient', async () => {
    vi.mocked(getCertificates).mockResolvedValue([issued]);
    vi.mocked(createCertificate).mockResolvedValue({ ...issued, id: 'cert-2', certificateNumber: 'CLN-2026-CERT2', correctsId: 'cert-1' });
    renderPage();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Correct' }));
    expect(await screen.findByText(/Correcting CLN-2026-CERT1/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Issue correction' }));
    await waitFor(() => expect(createCertificate).toHaveBeenCalledWith(expect.objectContaining({ patientId: 'patient-1', purpose: 'School attendance', correctsId: 'cert-1' })));
  });
});
