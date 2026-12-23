import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Box, MenuItem, TextField, Typography } from '@mui/material';
import { Link } from 'react-router-dom';
import { Package, Plus } from 'lucide-react';
import { permissionsForRoles } from '../auth/authorization';
import { useAuth } from '../hooks/useAuth';
import { FormField } from '../components/ui/FormField';
import { Badge } from '../components/ui/Badge';
import { StatusChip } from '../components/ui/StatusChip';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { Modal } from '../components/ui/Modal';
import { DataTable } from '../components/ui/DataTable';
import { EmptyState, ErrorState, LoadingState, MutationFeedback } from '../components/ui/States';
import { requestErrorMessage } from '../services/request-errors';
import { confirmDiscard, hasDraftChanges, useUnsavedChanges } from '../hooks/useUnsavedChanges';
import { clinicToday, fieldError } from '../services/form-validation';
import {
  adjustMedicineStock, createMedicine, getInventoryReconciliation, getMedicines,
  reconcileMedicineStock, stockInMedicine, updateMedicineInventory,
  type InventoryReconciliation, type Medicine, type MedicineBatch, type StockAdjustmentType,
} from '../services/api';

const emptyMedicine = { name: '', genericName: '', brand: '', category: '', dosageForm: '', unit: '', reorderLevel: '0' };
const emptyStock = { medicineId: '', batchNumber: '', expiresAt: '', quantity: '1', supplier: '' };
const formatDate = (value: string) => new Date(value).toLocaleDateString('en-PH', { timeZone: 'Asia/Manila' });
const whole = (value: string) => value.trim() !== '' && Number.isSafeInteger(Number(value));

type StockDialog = { kind: 'adjust'; medicine: Medicine; batch: MedicineBatch }
  | { kind: 'reconcile'; row: InventoryReconciliation };

function StockChangeDialog({ target, onClose, onSaved }: { target: StockDialog; onClose: () => void; onSaved: (message: string) => void }) {
  const [type, setType] = useState<StockAdjustmentType>('ADJUSTMENT');
  const [amount, setAmount] = useState(target.kind === 'reconcile' ? String(target.row.quantity) : '');
  const [reason, setReason] = useState('');
  const dirty = Boolean(reason || type !== 'ADJUSTMENT' || amount !== (target.kind === 'reconcile' ? String(target.row.quantity) : ''));
  const close = () => { if (!save.isPending && confirmDiscard(dirty)) onClose(); };
  const batchId = target.kind === 'adjust' ? target.batch.id : target.row.batchId;
  const current = target.kind === 'adjust' ? target.batch.quantity : target.row.quantity;
  const name = target.kind === 'adjust' ? target.medicine.name : target.row.medicine;
  const batchNumber = target.kind === 'adjust' ? target.batch.batchNumber : target.row.batchNumber;
  const expired = target.kind === 'adjust' && target.batch.state === 'EXPIRED';
  const entered = Number(amount);
  const newQuantity = target.kind === 'reconcile' ? entered : current + (type === 'ADJUSTMENT' ? entered : -entered);
  const valid = whole(amount) && reason.trim().length > 0 && reason.trim().length <= 160
    && newQuantity >= 0 && (target.kind === 'reconcile' || (entered !== 0 && (type === 'ADJUSTMENT' || entered > 0)
      && (type !== 'EXPIRED' || expired) && !(expired && newQuantity > current)));
  const save = useMutation({
    mutationFn: () => target.kind === 'adjust'
      ? adjustMedicineStock(batchId, { type, quantity: entered, expectedQuantity: current, reason: reason.trim() })
      : reconcileMedicineStock(batchId, {
        countedQuantity: entered, expectedQuantity: current, expectedLedgerQuantity: target.row.ledgerQuantity, reason: reason.trim(),
      }),
    onSuccess: () => onSaved(target.kind === 'adjust' ? 'Stock adjustment recorded.' : 'Physical count reconciled.'),
  });
  return <Modal open onClose={close} title={target.kind === 'adjust' ? 'Adjust batch stock' : 'Reconcile physical stock'}
    description={`${name} · Batch ${batchNumber}`} maxWidth="sm">
    <Box component="form" sx={{ display: 'grid', gap: 2 }} onSubmit={(event: FormEvent) => { event.preventDefault(); if (valid && !save.isPending) save.mutate(); }}>
      <Typography variant="body2">Recorded stock: {current}
        {target.kind === 'reconcile' && ` · Ledger balance: ${target.row.ledgerQuantity}`}</Typography>
      {target.kind === 'adjust' && <TextField select label="Movement type" value={type} onChange={(event) => setType(event.target.value as StockAdjustmentType)}>
        <MenuItem value="ADJUSTMENT">Stock adjustment (+/-)</MenuItem>
        <MenuItem value="DAMAGED">Damaged stock</MenuItem>
        <MenuItem value="LOST">Lost stock</MenuItem>
        <MenuItem value="EXPIRED" disabled={!expired}>Expired stock disposal</MenuItem>
      </TextField>}
      <FormField required type="number" label={target.kind === 'reconcile' ? 'Physical count' : type === 'ADJUSTMENT' ? 'Quantity change (+/-)' : 'Quantity to remove'}
        value={amount} onChange={(event) => setAmount(event.target.value)} slotProps={{ htmlInput: { step: 1, ...(target.kind === 'reconcile' || type !== 'ADJUSTMENT' ? { min: target.kind === 'reconcile' ? 0 : 1 } : {}) } }}
        error={amount && (!whole(amount) || newQuantity < 0 || (expired && newQuantity > current)) ? 'Enter a whole quantity that leaves valid stock.' : undefined}
        helperText={target.kind === 'reconcile' ? 'Count all remaining units, including any expired units still held for disposal.' : 'Use a negative change to reduce stock. Removal types subtract a positive number.'} />
      {whole(amount) && <Alert severity={newQuantity < 0 ? 'error' : 'info'}>Resulting stock: {newQuantity}
        {target.kind === 'reconcile' && ` · Ledger adjustment: ${entered - target.row.ledgerQuantity}`}</Alert>}
      <FormField label="Reason" required multiline minRows={2} value={reason} onChange={(event) => setReason(event.target.value)} slotProps={{ htmlInput: { maxLength: 160 } }} error={fieldError(save.error, 'reason')} />
      {save.isError && <Alert severity="error">{requestErrorMessage(save.error, 'Unable to update this batch. Reopen the dialog to refresh the stock.')}</Alert>}
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1 }}>
        <Button variant="secondary" onClick={close} disabled={save.isPending}>Cancel</Button>
        <Button type="submit" loading={save.isPending} disabled={!valid}>{target.kind === 'reconcile' ? 'Confirm reconciliation' : 'Record adjustment'}</Button>
      </Box>
    </Box>
  </Modal>;
}

export function InventoryPage() {
  const auth = useAuth();
  const canManage = permissionsForRoles(auth.user?.roles ?? []).has('inventory.manage');
  const queryClient = useQueryClient();
  const medicines = useQuery({ queryKey: ['medicines'], queryFn: getMedicines });
  const reconciliation = useQuery({ queryKey: ['inventory-reconciliation'], queryFn: getInventoryReconciliation });
  const [medicineForm, setMedicineForm] = useState(emptyMedicine);
  const [stockForm, setStockForm] = useState(emptyStock);
  const [edit, setEdit] = useState<Medicine | null>(null);
  const [editCategory, setEditCategory] = useState('');
  const [editThreshold, setEditThreshold] = useState('');
  const [target, setTarget] = useState<StockDialog | null>(null);
  const [feedback, setFeedback] = useState('');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [batchStatus, setBatchStatus] = useState('');
  const [discrepanciesOnly, setDiscrepanciesOnly] = useState(false);
  const expiryError = stockForm.expiresAt && stockForm.expiresAt <= clinicToday() ? 'Expiration date must be in the future.' : undefined;
  const editDirty = Boolean(edit && (editCategory !== (edit.category ?? '') || editThreshold !== String(edit.reorderLevel)));
  useUnsavedChanges(hasDraftChanges(medicineForm, emptyMedicine) || hasDraftChanges(stockForm, emptyStock) || editDirty || Boolean(target));
  const refresh = async () => {
    await Promise.all(['medicines', 'inventory-transactions', 'inventory-reconciliation', 'nurse-dashboard', 'dashboard-inventory', 'reports-summary', 'notifications']
      .map(key => queryClient.invalidateQueries({ queryKey: [key] })));
  };
  const create = useMutation({
    mutationFn: () => createMedicine({ ...medicineForm, name: medicineForm.name.trim(), category: medicineForm.category.trim(), reorderLevel: Number(medicineForm.reorderLevel) }),
    onSuccess: () => { setMedicineForm(emptyMedicine); setFeedback('Medicine added.'); void refresh(); },
  });
  const stockIn = useMutation({
    mutationFn: () => stockInMedicine({ ...stockForm, batchNumber: stockForm.batchNumber.trim(), quantity: Number(stockForm.quantity), expiresAt: new Date(stockForm.expiresAt).toISOString() }),
    onSuccess: () => { setStockForm(emptyStock); setFeedback('Stock received.'); void refresh(); },
  });
  const update = useMutation({
    mutationFn: () => updateMedicineInventory(edit!.id, { category: editCategory.trim() || null, reorderLevel: Number(editThreshold) }),
    onSuccess: () => { setEdit(null); setFeedback('Inventory settings saved.'); void refresh(); },
  });

  if (medicines.isLoading) return <LoadingState label="Loading medicine inventory..." />;
  if (medicines.isError) return <ErrorState error={medicines.error} message="Unable to load medicine inventory." onRetry={() => void medicines.refetch()} retrying={medicines.isFetching} />;
  const catalogue = medicines.data ?? [];
  const categories = [...new Set(catalogue.flatMap(item => item.category ? [item.category] : []))].sort();
  const matches = (value?: string | null) => (value ?? '').toLowerCase().includes(search.trim().toLowerCase());
  const visible = catalogue.filter(medicine =>
    (!category || (category === '__uncategorized' ? !medicine.category : medicine.category === category))
    && (!status || medicine.stockState === status)
    && (!batchStatus || medicine.batches.some(batch => batch.state === batchStatus))
    && ([medicine.name, medicine.genericName, medicine.brand, medicine.category].some(matches)
      || medicine.batches.some(batch => matches(batch.batchNumber) || matches(batch.supplier))));
  const reconciliationRows = (reconciliation.data ?? []).filter(row => !discrepanciesOnly || row.difference !== 0)
    .map(row => ({ ...row, id: row.batchId }));

  return <div className="space-y-6">
    <MutationFeedback open={Boolean(feedback)} message={feedback} onClose={() => setFeedback('')} />
    <header className="flex flex-wrap items-end justify-between gap-3 border-b border-medical-200 pb-6">
      <div><p className="text-[11px] font-semibold uppercase tracking-widest text-brokenshire-600">Inventory</p>
        <h1 className="mt-1 text-[26px] font-semibold tracking-tight text-medical-900">Medicine inventory</h1>
        <p className="mt-1 text-[13px] text-medical-500">Track batches, stock levels, and expiration dates.</p></div>
      <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}><Badge variant="success"><Package size={14} />{catalogue.length} medicines</Badge><Link to="/inventory/transactions">Stock movement history</Link></Box>
    </header>

    {canManage && <div className="grid gap-5 xl:grid-cols-2">
      <Card title="Add medicine" description="Create a medicine catalogue record.">
        <form onSubmit={(event) => { event.preventDefault(); if (medicineForm.name.trim() && medicineForm.dosageForm.trim() && medicineForm.unit.trim() && whole(medicineForm.reorderLevel) && Number(medicineForm.reorderLevel) >= 0 && !create.isPending) create.mutate(); }} className="grid gap-3 p-5 sm:grid-cols-2">
          {([
            ['name', 'Medicine name', true], ['genericName', 'Generic name', false], ['brand', 'Brand', false],
            ['category', 'Category', false], ['dosageForm', 'Dosage form', true], ['unit', 'Unit', true],
          ] as const).map(([key, label, required]) => <FormField key={key} label={label} required={required} value={medicineForm[key]} error={fieldError(create.error, key)}
            onChange={(event) => setMedicineForm({ ...medicineForm, [key]: event.target.value })} />)}
          <FormField label="Reorder level" required type="number" value={medicineForm.reorderLevel} onChange={(event) => setMedicineForm({ ...medicineForm, reorderLevel: event.target.value })}
            slotProps={{ htmlInput: { min: 0, step: 1 } }} />
          <Button type="submit" loading={create.isPending}><Plus size={16} />Add medicine</Button>
          {create.isError && <Alert severity="error" sx={{ gridColumn: '1 / -1' }}>{requestErrorMessage(create.error, 'Unable to add medicine.')}</Alert>}
        </form>
      </Card>
      <Card title="Stock in batch" description="Receive stock and record its supplier, expiration, and movement.">
        <form onSubmit={(event) => { event.preventDefault(); if (stockForm.medicineId && stockForm.batchNumber.trim() && stockForm.expiresAt && !expiryError && whole(stockForm.quantity) && Number(stockForm.quantity) > 0 && !stockIn.isPending) stockIn.mutate(); }} className="grid gap-3 p-5 sm:grid-cols-2">
          <FormField select required label="Medicine" value={stockForm.medicineId} onChange={(event) => setStockForm({ ...stockForm, medicineId: event.target.value })}>
            {catalogue.map(item => <MenuItem key={item.id} value={item.id}>{item.name}</MenuItem>)}
          </FormField>
          <FormField label="Batch number" required value={stockForm.batchNumber} onChange={(event) => setStockForm({ ...stockForm, batchNumber: event.target.value })} />
          <FormField label="Expiration date" type="date" required shrinkLabel value={stockForm.expiresAt} error={expiryError ?? fieldError(stockIn.error, 'expiresAt')} onChange={(event) => setStockForm({ ...stockForm, expiresAt: event.target.value })} />
          <FormField label="Quantity" type="number" required value={stockForm.quantity} onChange={(event) => setStockForm({ ...stockForm, quantity: event.target.value })} slotProps={{ htmlInput: { min: 1, step: 1 } }} />
          <FormField label="Supplier (optional)" value={stockForm.supplier} onChange={(event) => setStockForm({ ...stockForm, supplier: event.target.value })} />
          <Button type="submit" loading={stockIn.isPending} disabled={Boolean(expiryError)}>Stock in</Button>
          {stockIn.isError && <Alert severity="error" sx={{ gridColumn: '1 / -1' }}>{requestErrorMessage(stockIn.error, 'Unable to receive this batch.')}</Alert>}
        </form>
      </Card>
    </div>}

    <Card title="Current stock" description="Available stock excludes expired and depleted batches. Batches expiring within 30 days are marked.">
      <Box sx={{ p: 2.5, display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: '2fr 1fr 1fr 1fr' } }}>
        <FormField label="Search medicine, batch or supplier" value={search} onChange={(event) => setSearch(event.target.value)} />
        <FormField select label="Category" value={category} onChange={(event) => setCategory(event.target.value)}>
          <MenuItem value="">All categories</MenuItem><MenuItem value="__uncategorized">Uncategorized</MenuItem>
          {categories.map(item => <MenuItem key={item} value={item}>{item}</MenuItem>)}
        </FormField>
        <FormField select label="Stock status" value={status} onChange={(event) => setStatus(event.target.value)}>
          <MenuItem value="">All stock statuses</MenuItem><MenuItem value="IN_STOCK">In stock</MenuItem><MenuItem value="LOW_STOCK">Low stock</MenuItem><MenuItem value="OUT_OF_STOCK">Out of stock</MenuItem>
        </FormField>
        <FormField select label="Batch status" value={batchStatus} onChange={(event) => setBatchStatus(event.target.value)}>
          <MenuItem value="">All batch statuses</MenuItem><MenuItem value="AVAILABLE">Available</MenuItem><MenuItem value="EXPIRING_SOON">Expiring soon</MenuItem><MenuItem value="EXPIRED">Expired</MenuItem><MenuItem value="DEPLETED">Depleted</MenuItem>
        </FormField>
      </Box>
      {visible.length ? visible.map(medicine => <Box key={medicine.id} sx={{ borderTop: 1, borderColor: 'divider', p: 2.5 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1, mb: 1 }}>
          <Box><Typography variant="subtitle1" sx={{ fontWeight: 700 }}>{medicine.name} · {medicine.dosageForm}</Typography>
            <Typography variant="caption" color="text.secondary">{[medicine.genericName, medicine.brand, medicine.category || 'Uncategorized'].filter(Boolean).join(' · ')}</Typography>
            <Typography variant="body2">Available {medicine.stock} {medicine.unit} · Physical stock {medicine.totalStock} · Expired {medicine.expiredStock} · Reorder at {medicine.reorderLevel}</Typography></Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><StatusChip state={medicine.stockState} />
            {canManage && <Button variant="secondary" onClick={() => { update.reset(); setEdit(medicine); setEditCategory(medicine.category ?? ''); setEditThreshold(String(medicine.reorderLevel)); }}>Edit settings</Button>}</Box>
        </Box>
        {medicine.batches.length ? <DataTable pagination={false} data={medicine.batches.filter(batch => !batchStatus || batch.state === batchStatus)}
          columns={[
            { field: 'batchNumber', header: 'Batch' }, { field: 'supplier', header: 'Supplier', render: row => row.supplier || 'Not recorded' },
            { field: 'expiresAt', header: 'Expiry', render: row => formatDate(row.expiresAt) },
            { field: 'quantity', header: 'Physical stock' },
            { field: 'available', header: 'Available', render: row => row.dispensable ? row.quantity : 0 },
            { field: 'state', header: 'Status', render: row => <StatusChip state={row.state} /> },
            { field: 'actions', header: 'Actions', render: row => <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
              <Link to={`/inventory/transactions?batchId=${encodeURIComponent(row.id)}`}>History</Link>
              {canManage && <Button variant="secondary" onClick={() => setTarget({ kind: 'adjust', medicine, batch: row })}>Adjust</Button>}</Box> },
          ]} /> : <EmptyState inline title="No batches received for this medicine." />}
      </Box>) : <EmptyState title="No matching medicines" description="Adjust the filters or add a medicine to the catalogue." />}
    </Card>

    <Card title="Inventory reconciliation" description="Compare recorded batch stock with the complete movement ledger. Record an actual physical count to reconcile both balances."
      action={<Button variant="secondary" onClick={() => setDiscrepanciesOnly(!discrepanciesOnly)}>{discrepanciesOnly ? 'Show all batches' : 'Show discrepancies only'}</Button>}>
      {reconciliation.isLoading ? <LoadingState label="Checking stock ledger..." /> : reconciliation.isError
        ? <ErrorState error={reconciliation.error} message="Unable to load reconciliation." onRetry={() => void reconciliation.refetch()} />
        : reconciliationRows.length ? <DataTable key={String(discrepanciesOnly)} data={reconciliationRows} columns={[
          { field: 'medicine', header: 'Medicine' }, { field: 'batchNumber', header: 'Batch' },
          { field: 'quantity', header: 'Recorded' }, { field: 'ledgerQuantity', header: 'Ledger balance' },
          { field: 'difference', header: 'Difference', render: row => <Badge variant={row.difference === 0 ? 'success' : 'warning'}>{row.difference === 0 ? 'Balanced' : row.difference}</Badge> },
          { field: 'action', header: 'Actions', render: row => <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
            <Link to={`/inventory/transactions?batchId=${encodeURIComponent(row.batchId)}`}>History</Link>
            {canManage && <Button variant="secondary" onClick={() => setTarget({ kind: 'reconcile', row })}>Enter physical count</Button>}</Box> },
        ]} /> : <EmptyState inline title={discrepanciesOnly ? 'No stock ledger discrepancies found.' : 'No batches available for reconciliation.'} />}
    </Card>

    {edit && <Modal open onClose={() => { if (!update.isPending && confirmDiscard(editDirty)) setEdit(null); }} title={`Inventory settings · ${edit.name}`} maxWidth="sm">
      <Box component="form" sx={{ display: 'grid', gap: 2 }} onSubmit={(event) => {
        event.preventDefault(); if (whole(editThreshold) && Number(editThreshold) >= 0) update.mutate();
      }}>
        <FormField label="Category" value={editCategory} onChange={(event) => setEditCategory(event.target.value)} />
        <FormField label="Reorder level" required type="number" value={editThreshold} onChange={(event) => setEditThreshold(event.target.value)} slotProps={{ htmlInput: { min: 0, step: 1 } }} />
        {update.isError && <Alert severity="error">{requestErrorMessage(update.error, 'Unable to update inventory settings.')}</Alert>}
        <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end' }}><Button variant="secondary" disabled={update.isPending} onClick={() => { if (confirmDiscard(editDirty)) setEdit(null); }}>Cancel</Button><Button type="submit" loading={update.isPending}>Save settings</Button></Box>
      </Box>
    </Modal>}
    {target && <StockChangeDialog target={target} onClose={() => setTarget(null)} onSaved={(message) => { setTarget(null); setFeedback(message); void refresh(); }} />}
  </div>;
}
