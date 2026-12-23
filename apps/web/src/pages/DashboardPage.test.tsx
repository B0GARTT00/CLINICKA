import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { DashboardPage } from './DashboardPage';
import { getAppointments, getDentistDashboard, getMedicines, getReportsSummary } from '../services/api';
let roles = ['ADMINISTRATOR'];
vi.mock('../hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'user-1', roles } }) }));
vi.mock('../services/api', () => ({ getAnnouncements: vi.fn(), getAppointments: vi.fn(), getDentistDashboard: vi.fn(), getMedicines: vi.fn(), getReportsSummary: vi.fn() }));
afterEach(() => { cleanup(); vi.clearAllMocks(); roles = ['ADMINISTRATOR']; });
it('shows administration tools without requesting private clinic data', () => {
  render(<MemoryRouter><QueryClientProvider client={new QueryClient()}><DashboardPage /></QueryClientProvider></MemoryRouter>);
  expect(screen.getByRole('heading', { name: 'Administrator dashboard' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /User accounts/ })).toHaveAttribute('href', '/admin/users');
  expect(screen.queryByRole('link', { name: /patients/i })).not.toBeInTheDocument();
  for (const request of [getAppointments, getMedicines, getReportsSummary]) expect(request).not.toHaveBeenCalled();
});

it('shows the dentist the four clinical panels using scoped dashboard data', async () => {
  roles = ['DENTIST'];
  const patient = { id: 'patient-1', firstName: 'Ana', lastName: 'Santos', patientNumber: 'P-1' };
  vi.mocked(getDentistDashboard).mockResolvedValue({
    today: '2027-05-11',
    appointments: [{ id: 'appointment-1', scheduledAt: '2027-05-11T02:00:00Z', purpose: 'Dental examination', status: 'CONFIRMED', patient }],
    records: [{ id: 'record-1', examinedAt: '2027-05-10T02:00:00Z', hasGingivitis: true, hasPeriodontitis: false, needsOralProphylaxis: false, patient }],
    certificates: [{ id: 'certificate-1', issuedAt: '2027-05-10T02:00:00Z', sentAt: null, type: 'OTHER', purpose: 'Dental clearance', patient }],
    followUps: [{ id: 'follow-1', dueAt: '2027-05-10T00:00:00Z', kind: 'WAIVER', patient }],
  });
  render(<MemoryRouter><QueryClientProvider client={new QueryClient()}><DashboardPage /></QueryClientProvider></MemoryRouter>);
  expect(await screen.findByRole('heading', { name: 'Dentist dashboard' })).toBeInTheDocument();
  for (const value of ['Dental examination', 'Gingivitis', 'Dental clearance', 'Overdue']) {
    expect(await screen.findByText(value)).toBeInTheDocument();
  }
  expect(screen.getAllByRole('link', { name: 'Ana Santos' })[0]).toHaveAttribute('href', '/patients/patient-1');
  expect(getAppointments).not.toHaveBeenCalled();
});
