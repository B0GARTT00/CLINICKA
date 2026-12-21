import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  downloadPrivateDocument,
  getAuditLogs,
  getPatient,
  getPatientDocuments,
} from '../services/api';
import { PatientProfilePage } from './PatientProfilePage';

let roles = ['CLINIC_NURSE'];

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 'clinic-user', roles } }),
}));

vi.mock('../services/api', () => ({
  getPatient: vi.fn(),
  getPatientDocuments: vi.fn(),
  getAuditLogs: vi.fn(),
  downloadPrivateDocument: vi.fn(),
  previewPrivateDocument: vi.fn(),
  uploadPatientDocument: vi.fn(),
  deletePrivateDocument: vi.fn(),
  updatePatient: vi.fn(),
  updatePatientHealthRecord: vi.fn(),
  updateMyPatientHealthRecord: vi.fn(),
}));

const patient = {
  id: 'patient-1',
  patientNumber: 'CLN-2026-00001',
  type: 'STUDENT' as const,
  firstName: 'Ana',
  lastName: 'Santos',
  allergies: [{ id: 'allergy-1', allergen: 'Peanuts', isActive: true }],
  conditions: [{ id: 'condition-1', name: 'Asthma', isActive: true }],
  medicalHistories: [{ id: 'history-1', summary: 'Prior surgery', notes: 'Appendectomy', recordedAt: '2024-06-01T10:00:00.000Z', isActive: false }],
  visits: [{
    id: 'visit-1',
    visitDate: '2026-02-01T09:00:00.000Z',
    chiefComplaint: 'Cough',
    status: 'COMPLETED',
    clinician: { id: 'doctor-1', displayName: 'Dr One' },
    vitalSigns: [],
    consultations: [{
      id: 'consultation-1',
      createdAt: '2026-02-01T09:30:00.000Z',
      assessment: 'Upper respiratory infection',
      plan: 'Rest and fluids',
      clinician: { id: 'doctor-1', displayName: 'Dr One' },
      diagnoses: [{ id: 'diagnosis-1', description: 'URI', createdAt: '2026-02-01T09:30:00.000Z' }],
      treatments: [{ id: 'treatment-1', description: 'Supportive care', createdAt: '2026-02-01T09:30:00.000Z' }],
      prescriptions: [{
        id: 'prescription-1',
        createdAt: '2026-02-01T09:30:00.000Z',
        instructions: 'Take with food',
        items: [{ id: 'item-1', medicineName: 'Example medicine', dosage: '10 mg', frequency: 'Twice daily', duration: '5 days' }],
      }],
    }],
  }],
  vaccinations: [],
  screenings: [],
  certificates: [],
  clearances: [],
  dentalRecords: [],
  emergencyContacts: [],
} as const;

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/patients/patient-1']}>
        <Routes>
          <Route path="/patients/:id" element={<PatientProfilePage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  roles = ['CLINIC_NURSE'];
  vi.mocked(getPatient).mockResolvedValue(patient as never);
  vi.mocked(getPatientDocuments).mockResolvedValue([{
    id: 'document-1',
    filename: 'lab-result.pdf',
    mimeType: 'application/pdf',
    storageKey: 'private/document-1',
    sizeBytes: 1024,
    isPrivate: true,
    createdAt: '2026-02-01T10:00:00.000Z',
  }]);
  vi.mocked(getAuditLogs).mockResolvedValue([]);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('PatientProfilePage clinical workspace', () => {
  it('shows previous history, full consultation notes, medication caveat, timeline, and document access', async () => {
    renderPage();
    const user = userEvent.setup();

    expect(await screen.findByText('Previous Medical History')).toBeInTheDocument();
    expect(screen.getByText('Appendectomy')).toBeInTheDocument();
    expect(screen.getByText('Current Medications')).toBeInTheDocument();
    expect(screen.getByText(/not be treated as a confirmed current medication list/)).toBeInTheDocument();
    expect(screen.getAllByText('Example medicine').length).toBeGreaterThan(0);
    expect(screen.getByText('Clinical History Timeline')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Consultations' }));
    expect(screen.getAllByText('Upper respiratory infection').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Rest and fluids').length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: 'Download' }));
    expect(downloadPrivateDocument).toHaveBeenCalledWith('document-1', 'lab-result.pdf');
  });

  it('keeps editing actions scoped to the signed-in role without adding ownership labels to the record', async () => {
    roles = ['DOCTOR'];
    renderPage();
    await screen.findByText('Patient profile');

    expect(screen.queryByText('Record access')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit patient information' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add examination results' })).toBeInTheDocument();
  });
});
