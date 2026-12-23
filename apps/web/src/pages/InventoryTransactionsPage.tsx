import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router-dom';
import { MenuItem } from '@mui/material';
import { Button } from '../components/ui/button';
import { DataTable } from '../components/ui/DataTable';
import { FormField } from '../components/ui/FormField';
import { Badge } from '../components/ui/Badge';
import { Card } from '../components/ui/card';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/States';
import { Search } from 'lucide-react';
import { getInventoryTransactions, getMedicines } from '../services/api';
import { DateRangeFields, PageFilters } from '../components/ui/PageFilters';

interface TransactionRow {
  id: string;
  type: string;
  quantity: number;
  reason?: string | null;
  actor?: { displayName: string } | null;
  createdAt: string;
  medicineBatch?: {
    id: string;
    batchNumber: string;
    medicine: {
      id: string;
      name: string;
      genericName?: string | null;
      unit: string;
    };
  };
}

const transactionLabels: Record<string, string> = {
  STOCK_IN: 'Stock in',
  ADJUSTMENT: 'Adjustment',
  DISPENSE: 'Dispensed',
  RETURNED: 'Returned',
  EXPIRED: 'Expired',
  DAMAGED: 'Damaged',
  LOST: 'Lost',
};

const typeBadgeMap: Record<string, 'success' | 'info' | 'warning'> = {
  STOCK_IN: 'success',
  DISPENSE: 'info',
  RETURNED: 'success',
  ADJUSTMENT: 'warning',
  EXPIRED: 'warning',
  DAMAGED: 'warning',
  LOST: 'warning',
};

const typeFilters = ['STOCK_IN', 'ADJUSTMENT', 'DISPENSE', 'RETURNED', 'EXPIRED', 'DAMAGED', 'LOST'] as const;

export function InventoryTransactionsPage() {
  const [params, setParams] = useSearchParams();
  const batchId = params.get('batchId') ?? '';
  const [page, setPage] = useState(1);
  const [medicineId, setMedicineId] = useState('');
  const medicines = useQuery({ queryKey: ['medicines'], queryFn: getMedicines });
  const selectedBatch = medicines.data?.flatMap(medicine => medicine.batches.map(batch => ({ ...batch, medicine: medicine.name }))).find(batch => batch.id === batchId);
  const form = useForm({
    defaultValues: { type: '', search: '', from: '', to: '' },
    mode: 'onChange',
  });

  const type = useWatch({ control: form.control, name: 'type' });
  const from = useWatch({ control: form.control, name: 'from' });
  const to = useWatch({ control: form.control, name: 'to' });

  const [debouncedSearch, setDebouncedSearch] = useState('');
  useEffect(() => { setPage(1); }, [type, debouncedSearch, from, to, medicineId, batchId]);
  const invalidRange = Boolean(from && to && from > to);

  const transactions = useQuery({
    queryKey: ['inventory-transactions', type, debouncedSearch, from, to, medicineId, batchId, page],
    enabled: !invalidRange,
    queryFn: () =>
      getInventoryTransactions({
        type: type || undefined,
        search: debouncedSearch.trim() || undefined,
        from: from ? new Date(`${from}T00:00:00+08:00`).toISOString() : undefined,
        to: to ? new Date(`${to}T23:59:59.999+08:00`).toISOString() : undefined,
        medicineId: medicineId || undefined, batchId: batchId || undefined, page,
      }),
  });

  const { isLoading, isError } = transactions;

  const columns = [
    { field: 'name', header: 'Medicine', sortable: true, render: (row: TransactionRow) => row.medicineBatch?.medicine?.name ?? '' },
    { field: 'batchNumber', header: 'Batch', sortable: true, render: (row: TransactionRow) => row.medicineBatch?.batchNumber ?? '' },
    {
      field: 'type',
      header: 'Type',
      sortable: true,
      render: (row: TransactionRow) => <Badge variant={typeBadgeMap[row.type] ?? 'neutral'}>{transactionLabels[row.type] ?? row.type}</Badge>,
    },
    {
      field: 'quantity',
      header: 'Quantity',
      sortable: true,
      render: (row: TransactionRow) => (
        <span className="flex items-center gap-1 font-semibold" style={{ color: row.quantity > 0 ? '#047857' : '#111916' }}>
          {row.quantity > 0 ? <span>+</span> : row.quantity < 0 ? <span>−</span> : null}
          {Math.abs(row.quantity)} {row.medicineBatch?.medicine?.unit ?? ''}
        </span>
      ),
    },
    { field: 'createdAt', header: 'Date', sortable: true, render: (row: TransactionRow) => new Date(row.createdAt).toLocaleString() },
    { field: 'reason', header: 'Reason', render: (row: TransactionRow) => row.reason || '—' },
    { field: 'actor', header: 'Recorded by', render: (row: TransactionRow) => row.actor?.displayName || 'Not recorded' },
  ];

  return (
    <div className="space-y-6">
      <header className="flex items-end justify-between border-b border-medical-200 pb-6">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-widest text-brokenshire-600">Inventory</p>
          <h1 className="mt-1 text-[26px] font-semibold tracking-tight text-medical-900">Transaction history</h1>
          <p className="mt-1 text-[13px] text-medical-500">Trace every stock movement by medicine, batch, type, and date.</p>
        </div>
        <Link to="/inventory/medicines">Back to inventory</Link>
      </header>

      <Card title="Filters" description="Narrow the audit trail without changing inventory data.">
        <PageFilters className="grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-4" onSubmit={(e) => e.preventDefault()}>
          <SearchFilterInput onSearchChange={setDebouncedSearch} />
          <FormField
            label="Movement type"
            select
            value={type} onChange={(event) => form.setValue('type', event.target.value)}
          >
            <MenuItem value="">All movements</MenuItem>
            {typeFilters.map((value) => (
              <MenuItem key={value} value={value}>{transactionLabels[value]}</MenuItem>
            ))}
          </FormField>
          <FormField select label="Medicine" value={medicineId} onChange={(event) => setMedicineId(event.target.value)}>
            <MenuItem value="">All medicines</MenuItem>
            {(medicines.data ?? []).map(item => <MenuItem key={item.id} value={item.id}>{item.name}</MenuItem>)}
          </FormField>
          <DateRangeFields from={from} to={to} invalid={invalidRange} helperText={invalidRange ? 'End date must be on or after start date.' : 'Philippine time'} onChange={(field, value) => form.setValue(field, value)} />
          {batchId && <Button type="button" variant="secondary" onClick={() => setParams({})}>Clear batch filter</Button>}
        </PageFilters>
      </Card>

      <Card title="Stock movements" description="Positive quantities add stock; negative quantities reduce it.">
        {batchId && <p className="px-5 py-2 text-sm">{selectedBatch ? `${selectedBatch.medicine} · Batch ${selectedBatch.batchNumber}` : 'Showing movements for a selected batch.'}</p>}
        {invalidRange && <EmptyState title="Invalid date range" description="Choose an end date on or after the start date." />}
        {isLoading && <LoadingState label="Loading transaction history..." />}
        {isError && <ErrorState error={transactions.error} message="Unable to load inventory transaction history."
          onRetry={() => void transactions.refetch()} retrying={transactions.isFetching} />}
        {!invalidRange && !isLoading && !isError && !transactions.data?.length && (
          <EmptyState title="No transactions found" description="Try changing the filters, or stock in a medicine to create the first movement." />
        )}
        {!invalidRange && !isLoading && !isError && transactions.data?.length && (
          <DataTable key={`${type}-${medicineId}-${batchId}-${debouncedSearch}-${from}-${to}-${page}`}
            columns={columns}
            data={transactions.data}
            sortField="createdAt"
            sortOrder="desc"
          />
        )}
        {!invalidRange && <div className="flex items-center justify-between px-5 py-3">
          <Button variant="secondary" disabled={page === 1 || transactions.isFetching} onClick={() => setPage(page - 1)}>Previous movements</Button>
          <span className="text-sm">Page {page}</span>
          <Button variant="secondary" disabled={(transactions.data?.length ?? 0) < 250 || transactions.isFetching} onClick={() => setPage(page + 1)}>Next movements</Button>
        </div>}
      </Card>
    </div>
  );
}

function SearchFilterInput({ onSearchChange }: { onSearchChange: (value: string) => void }) {
  const [localValue, setLocalValue] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      onSearchChange(localValue);
    }, 300);

    return () => clearTimeout(timer);
  }, [localValue, onSearchChange]);

  return (
    <FormField
      label="Search medicine or batch"
      name="search"
      id="search"
      value={localValue}
      onChange={(e) => setLocalValue(e.target.value)}
      placeholder="Paracetamol or LOT-101"
    >
      <span className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true">
        <Search className="h-4 w-4 text-medical-400" />
      </span>
    </FormField>
  );
}
