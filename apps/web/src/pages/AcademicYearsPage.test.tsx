import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup } from '@testing-library/react';
import {
  activateAcademicYear,
  activateSemester,
  archiveAcademicYear,
  archiveSemester,
  createSemester,
} from '../services/api';
import { AcademicYearsPage } from './AcademicYearsPage';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';

vi.mock('../services/api', () => ({
  getAcademicYears: vi.fn().mockResolvedValue([
    {
      id: 'old-year',
      label: '2027-2028',
      startsAt: '2027-08-01T00:00:00.000Z',
      endsAt: '2028-07-31T00:00:00.000Z',
      isActive: false,
      archiveStatus: 'ACTIVE',
      semesters: [{
        id: 'old-semester',
        label: 'First Semester',
        term: 'FIRST',
        startsAt: '2027-08-01T00:00:00.000Z',
        endsAt: '2027-12-20T00:00:00.000Z',
        isActive: false,
        archiveStatus: 'ACTIVE',
      }],
      _count: { requirements: 2, clearances: 1 },
    },
    {
      id: 'current-year',
      label: '2028-2029',
      startsAt: '2028-08-01T00:00:00.000Z',
      endsAt: '2029-07-31T00:00:00.000Z',
      isActive: true,
      archiveStatus: 'ACTIVE',
      semesters: [],
      _count: { requirements: 0, clearances: 0 },
    },
  ]),
  createAcademicYear: vi.fn(),
  createSemester: vi.fn().mockResolvedValue({ id: 'new-semester' }),
  activateAcademicYear: vi.fn().mockResolvedValue({ id: 'old-year' }),
  activateSemester: vi.fn().mockResolvedValue({ id: 'old-semester' }),
  archiveAcademicYear: vi.fn().mockResolvedValue({ id: 'old-year' }),
  archiveSemester: vi.fn().mockResolvedValue({ id: 'old-semester' }),
}));

afterEach(cleanup);

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={queryClient}><RouterProvider router={createMemoryRouter([{ path: '/', element: <AcademicYearsPage /> }])} /></QueryClientProvider>);
}

describe('AcademicYearsPage period management', () => {
  it('creates a semester linked to its selected academic year', async () => {
    const user = userEvent.setup();
    renderPage();

    await screen.findByText('Academic-period history');
    await user.click(screen.getByRole('combobox', { name: 'Academic year' }));
    await user.click(await screen.findByRole('option', { name: '2027-2028' }));
    await user.type(screen.getAllByRole('textbox', { name: 'Label' })[1], 'Second Semester');
    fireEvent.change(screen.getAllByLabelText('Starts')[1], { target: { value: '2028-01-15' } });
    fireEvent.change(screen.getAllByLabelText('Ends')[1], { target: { value: '2028-05-30' } });
    await user.click(screen.getByRole('button', { name: 'Add semester' }));

    await waitFor(() => expect(createSemester).toHaveBeenCalledWith({
      academicYearId: 'old-year',
      term: 'FIRST',
      label: 'Second Semester',
      startsAt: new Date('2028-01-15').toISOString(),
      endsAt: new Date('2028-05-30').toISOString(),
    }));
  });

  it('activates and archives inactive academic periods', async () => {
    const user = userEvent.setup();
    renderPage();

    await screen.findByText('Academic-period history');
    await user.click(screen.getByRole('button', { name: 'Activate year' }));
    await user.click(screen.getByRole('button', { name: 'Activate semester' }));
    await user.click(screen.getAllByRole('button', { name: 'Archive' })[0]);

    expect(vi.mocked(activateAcademicYear).mock.calls[0][0]).toBe('old-year');
    expect(vi.mocked(activateSemester).mock.calls[0][0]).toBe('old-semester');
    expect(vi.mocked(archiveAcademicYear).mock.calls[0][0]).toBe('old-year');
    expect(archiveSemester).not.toHaveBeenCalled();
  });
});
