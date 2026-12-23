import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MenuItem } from '@mui/material';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DataTable } from './DataTable';
import { FormField } from './FormField';
import { Modal } from './Modal';
import { ConfirmDialog } from './ConfirmDialog';
import { PageFilters, DateRangeFields } from './PageFilters';
import { PatientSummary } from './PatientSummary';
import { RecordCard } from './RecordCard';

afterEach(cleanup);

describe('shared MUI workflow patterns', () => {
  it('preserves independently controlled date range fields and the filter submit', () => {
    const onChange = vi.fn();
    const onSubmit = vi.fn((event) => event.preventDefault());
    render(<PageFilters onSubmit={onSubmit}>
      <DateRangeFields from="2027-05-01" to="2027-05-31" required onChange={onChange} />
      <button type="submit">Apply</button>
    </PageFilters>);
    fireEvent.change(screen.getByLabelText(/^From/), { target: { value: '2027-05-02' } });
    expect(onChange).toHaveBeenCalledWith('from', '2027-05-02');
    expect(screen.getByLabelText(/^To/)).toHaveValue('2027-05-31');
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('supports confirmation content and preserves the record action callback', () => {
    const onConfirm = vi.fn();
    const onClose = vi.fn();
    render(<ConfirmDialog open title="Cancel visit" onClose={onClose} onConfirm={onConfirm} confirmLabel="Cancel visit" cancelLabel="Keep visit">
      <FormField label="Cancellation reason" />
    </ConfirmDialog>);
    expect(screen.getByLabelText('Cancellation reason')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel visit' }));
    fireEvent.click(screen.getByRole('button', { name: 'Keep visit' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('shows patient identity, clinical details, and independent record actions', () => {
    const open = vi.fn();
    render(<RecordCard action={<button onClick={open}>Open record</button>}>
      <PatientSummary patient={{ firstName: 'Ana', lastName: 'Santos', patientNumber: 'P-1' }} detail="Screening" />
    </RecordCard>);
    expect(screen.getByText('Ana Santos')).toBeInTheDocument();
    expect(screen.getByText('P-1 · Screening')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Open record' }));
    expect(open).toHaveBeenCalledTimes(1);
  });
  it('associates unnamed select fields with unique accessible labels', () => {
    render(
      <>
        <FormField select label="First status" value="ACTIVE" onChange={() => undefined}>
          <MenuItem value="ACTIVE">Active</MenuItem>
        </FormField>
        <FormField select label="Second status" value="ACTIVE" onChange={() => undefined}>
          <MenuItem value="ACTIVE">Active</MenuItem>
        </FormField>
      </>,
    );

    const first = screen.getByLabelText('First status');
    const second = screen.getByLabelText('Second status');
    expect(first).toHaveAttribute('id');
    expect(second).toHaveAttribute('id');
    expect(first.id).not.toBe(second.id);
  });

  it('keeps date labels above the native date input', () => {
    render(
      <FormField
        label="Date received"
        type="date"
        slotProps={{ inputLabel: { shrink: true } }}
      />,
    );

    expect(screen.getAllByText('Date received')[0]).toHaveClass('MuiInputLabel-shrink');
  });

  it('gives each open modal unique accessible title and description references', () => {
    render(
      <>
        <Modal open onClose={() => undefined} title="First dialog" description="First description"><div>First content</div></Modal>
        <Modal open onClose={() => undefined} title="Second dialog" description="Second description"><div>Second content</div></Modal>
      </>,
    );

    const dialogs = screen.getAllByRole('dialog', { hidden: true });
    const titleIds = dialogs.map((dialog) => dialog.getAttribute('aria-labelledby'));
    const descriptionIds = dialogs.map((dialog) => dialog.getAttribute('aria-describedby'));
    expect(new Set(titleIds).size).toBe(2);
    expect(new Set(descriptionIds).size).toBe(2);
    titleIds.forEach((id) => expect(document.querySelectorAll(`#${id}`)).toHaveLength(1));
    descriptionIds.forEach((id) => expect(document.querySelectorAll(`#${id}`)).toHaveLength(1));
  });

  it('keeps passive rows non-interactive and supports keyboard activation for clickable rows', () => {
    const columns = [{ field: 'name', header: 'Name' }];
    const data = [{ id: 'patient-1', name: 'Ana Santos' }];
    const { rerender } = render(<DataTable columns={columns} data={data} pagination={false} />);

    const passiveRow = screen.getByRole('row', { name: 'Ana Santos' });
    expect(passiveRow).not.toHaveAttribute('role', 'button');
    expect(passiveRow).not.toHaveAttribute('aria-selected');

    const onRowClick = vi.fn();
    rerender(<DataTable columns={columns} data={data} pagination={false} onRowClick={onRowClick} />);
    const activeRow = screen.getByRole('button', { name: 'Ana Santos' });
    fireEvent.keyDown(activeRow, { key: 'Enter' });
    expect(onRowClick).toHaveBeenCalledWith(data[0]);
  });
});
