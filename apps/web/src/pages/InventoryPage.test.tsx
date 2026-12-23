import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { InventoryPage } from './InventoryPage';
import { adjustMedicineStock, getInventoryReconciliation, getMedicines, reconcileMedicineStock, type Medicine } from '../services/api';

let roles = ['CLINIC_NURSE'];
vi.mock('../hooks/useAuth', () => ({ useAuth: () => ({ user: { roles } }) }));
vi.mock('../services/api', () => ({
  getMedicines: vi.fn(), getInventoryReconciliation: vi.fn(), adjustMedicineStock: vi.fn(),
  createMedicine: vi.fn(), stockInMedicine: vi.fn(), updateMedicineInventory: vi.fn(), reconcileMedicineStock: vi.fn(),
}));
const medicine: Medicine = { id: 'med-1', name: 'Test medicine', dosageForm: 'Tablet', category: 'Analgesic', unit: 'tablet',
  reorderLevel: 5, stock: 8, totalStock: 10, expiredStock: 2, stockState: 'IN_STOCK', lowStock: false,
  batches: [
    { id: 'batch-1', batchNumber: 'ACTIVE-1', quantity: 8, expiresAt: '2099-01-01', supplier: 'Test Supplier', state: 'AVAILABLE', dispensable: true },
    { id: 'batch-2', batchNumber: 'EXPIRED-1', quantity: 2, expiresAt: '2020-01-01', state: 'EXPIRED', dispensable: false },
  ] };

function renderPage() {
  vi.mocked(getMedicines).mockResolvedValue([medicine]);
  vi.mocked(getInventoryReconciliation).mockResolvedValue([{ batchId: 'batch-1', batchNumber: 'ACTIVE-1', medicineId: 'med-1', medicine: 'Test medicine', quantity: 8, ledgerQuantity: 7, difference: 1 }]);
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><RouterProvider router={createMemoryRouter([{ path: '/', element: <InventoryPage /> }])} /></QueryClientProvider>);
}

afterEach(() => { cleanup(); vi.clearAllMocks(); roles = ['CLINIC_NURSE']; });

it('shows supplier, batch expiry, and the ledger comparison, and records a reasoned adjustment', async () => {
  renderPage();
  expect(await screen.findByText('Test Supplier')).toBeInTheDocument();
  expect(screen.getByText('Expired')).toBeInTheDocument();
  const user = userEvent.setup();
  await user.click(screen.getAllByRole('button', { name: 'Adjust' })[0]);
  fireEvent.change(screen.getByLabelText(/^Quantity change/), { target: { value: '-1' } });
  await user.type(screen.getByLabelText(/^Reason/), 'Count correction');
  await user.click(screen.getByRole('button', { name: 'Record adjustment' }));
  expect(adjustMedicineStock).toHaveBeenCalledWith('batch-1', { type: 'ADJUSTMENT', quantity: -1, expectedQuantity: 8, reason: 'Count correction' });
  expect(await screen.findByText('Stock adjustment recorded.')).toBeInTheDocument();
});

it('keeps stock mutations out of the read-only staff interface', async () => {
  roles = ['CLINIC_STAFF'];
  renderPage();
  await screen.findByText('Test Supplier');
  expect(screen.queryByRole('button', { name: 'Adjust' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Enter physical count' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Stock in' })).not.toBeInTheDocument();
});

it('passes the expected physical and ledger quantities with a reconciliation count', async () => {
  renderPage();
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: 'Enter physical count' }));
  fireEvent.change(screen.getByLabelText(/^Physical count/), { target: { value: '6' } });
  await user.type(screen.getByLabelText(/^Reason/), 'Stocktake');
  expect(screen.getByText(/Ledger adjustment: -1/)).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Confirm reconciliation' }));
  expect(reconcileMedicineStock).toHaveBeenCalledWith('batch-1', { countedQuantity: 6, expectedQuantity: 8, expectedLedgerQuantity: 7, reason: 'Stocktake' });
});
