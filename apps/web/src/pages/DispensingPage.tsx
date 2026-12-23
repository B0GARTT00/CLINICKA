import { requestErrorMessage } from '../services/request-errors';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ClipboardPlus, PackageCheck } from 'lucide-react';
import { useState } from 'react';
import { Alert, Box, MenuItem, Typography } from '@mui/material';
import { PatientPicker } from '../components/PatientPicker';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { StatusLabel } from '../components/ui/StatusChip';
import { ErrorState, LoadingState } from '../components/ui/States';
import { FormField } from '../components/ui/FormField';
import { PageHeader } from '../components/ui/PageHeader';
import { createDispensation, getActiveVisits, getDispensations, getMedicines } from '../services/api';

export function DispensingPage() {
  const queryClient = useQueryClient();
  const medicines = useQuery({ queryKey: ['medicines'], queryFn: getMedicines });
  const dispensations = useQuery({ queryKey: ['dispensations'], queryFn: getDispensations });
  const visits = useQuery({ queryKey: ['active-visits'], queryFn: getActiveVisits });
  const [form, setForm] = useState({
    patientId: '',
    clinicVisitId: '',
    medicineBatchId: '',
    quantity: '1',
    instructions: '',
  });
  const dispense = useMutation({
    mutationFn: () =>
      createDispensation({
        patientId: form.patientId,
        clinicVisitId: form.clinicVisitId,
        items: [
          {
            medicineBatchId: form.medicineBatchId,
            quantity: Number(form.quantity),
            instructions: form.instructions,
          },
        ],
      }),
    onSuccess: () => {
      setForm({ patientId: '', clinicVisitId: '', medicineBatchId: '', quantity: '1', instructions: '' });
      void queryClient.invalidateQueries({ queryKey: ['dispensations'] });
      void queryClient.invalidateQueries({ queryKey: ['medicines'] });
    },
  });

  if (medicines.isLoading || dispensations.isLoading || visits.isLoading)
    return <LoadingState label="Loading dispensing records..." />;
  if (medicines.isError || dispensations.isError || visits.isError)
    return <ErrorState error={medicines.error ?? dispensations.error ?? visits.error} message="Unable to load dispensing records." />;
  const batches =
    medicines.data?.flatMap((medicine) =>
      medicine.batches
        .filter((batch) => batch.dispensable)
        .map((batch) => ({ ...batch, medicineName: medicine.name, unit: medicine.unit })),
    ) ?? [];
  const patientVisits = visits.data?.filter((visit) => visit.patientId === form.patientId) ?? [];
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      <PageHeader
        eyebrow="Inventory"
        title="Medicine dispensing"
        description="Dispense stock to a patient while preserving transaction history."
        action={
          <Badge variant="success">
            <PackageCheck size={14} />
            {dispensations.data?.length ?? 0} transactions
          </Badge>
        }
      />
      <Card
        title="Dispense medicine"
        description="Search for the patient, then choose an available medicine batch. Expired and insufficient batches cannot be dispensed."
      >
        <Box
          component="form"
          sx={{
            display: 'grid',
            gap: 1.5,
            p: 2.5,
            gridTemplateColumns: {
              xs: '1fr',
              sm: 'repeat(2, 1fr)',
              lg: 'minmax(220px,1.5fr) minmax(220px,1.5fr) 2fr 100px 1fr auto',
            },
            alignItems: 'center',
          }}
          onSubmit={(event) => {
            event.preventDefault();
            if (!form.patientId || !form.clinicVisitId) return;
            dispense.mutate();
          }}
        >
          <PatientPicker
            value={form.patientId}
            onChange={(patientId) => setForm((current) => ({ ...current, patientId, clinicVisitId: '' }))}
          />
          <FormField
            select
            required
            fullWidth
            size="small"
            label="Clinic visit"
            value={form.clinicVisitId}
            disabled={!form.patientId}
            onChange={(event) => setForm({ ...form, clinicVisitId: event.target.value })}
            helperText={form.patientId && !patientVisits.length ? 'No active clinic visit for this patient.' : 'Required for prescription reconciliation.'}
          >
            <MenuItem value="">Select active visit</MenuItem>
            {patientVisits.map((visit) => (
              <MenuItem key={visit.id} value={visit.id}>
                {new Date(visit.visitDate).toLocaleString()} · <StatusLabel state={visit.status} /> · {visit.chiefComplaint || 'Clinic visit'}
              </MenuItem>
            ))}
          </FormField>
          <FormField
            select
            required
            fullWidth
            size="small"
            label="Medicine batch"
            value={form.medicineBatchId}
            onChange={(event) => setForm({ ...form, medicineBatchId: event.target.value })}
          >
            <MenuItem value="">Select batch</MenuItem>
            {batches.map((batch) => (
              <MenuItem key={batch.id} value={batch.id}>
                {batch.medicineName} · {batch.batchNumber} · {batch.quantity} {batch.unit}s
              </MenuItem>
            ))}
          </FormField>
          <FormField
            required
            fullWidth
            size="small"
            type="number"
            label="Quantity"
            value={form.quantity}
            onChange={(event) => setForm({ ...form, quantity: event.target.value })}
            slotProps={{ htmlInput: { min: 1 } }}
          />
          <FormField
            fullWidth
            size="small"
            label="Instructions"
            value={form.instructions}
            onChange={(event) => setForm({ ...form, instructions: event.target.value })}
            placeholder="After meals"
          />
          <Button type="submit" disabled={!form.patientId || !form.clinicVisitId || dispense.isPending}>
            <ClipboardPlus className="h-4 w-4" />
            Dispense
          </Button>
        </Box>
        {dispense.isError && (
          <Alert severity="error" sx={{ mx: 2.5, mb: 2 }}>
            {requestErrorMessage(dispense.error, 'Unable to dispense. Check the patient, batch, quantity, and expiration date.')}
          </Alert>
        )}
      </Card>
      <Card title="Dispensing history" description="Recent medicine transactions.">
        {dispensations.data?.length ? (
          <Box>
            {dispensations.data.map((record) => (
              <Box
                sx={{
                  display: 'flex',
                  flexDirection: { xs: 'column', sm: 'row' },
                  alignItems: { sm: 'center' },
                  justifyContent: 'space-between',
                  gap: 1,
                  px: 2.5,
                  py: 2,
                  borderBottom: 1,
                  borderColor: 'divider',
                  '&:last-child': { borderBottom: 0 },
                }}
                key={record.id}
              >
                <Box>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>
                    {record.patient.firstName} {record.patient.lastName}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {record.patient.patientNumber} · {record.clinicVisitId ? `Visit ${record.clinicVisitId.slice(0, 8)}` : 'Legacy unlinked record'} ·{' '}
                    {record.items
                      .map((item) => `${item.medicineBatch.medicine.name} x${item.quantity}`)
                      .join(', ')}
                  </Typography>
                </Box>
                <Typography variant="caption" color="text.secondary">
                  {new Date(record.createdAt).toLocaleString()}
                </Typography>
              </Box>
            ))}
          </Box>
        ) : (
          <Typography sx={{ p: 2.5 }} variant="body2" color="text.secondary">
            No dispensing transactions yet.
          </Typography>
        )}
      </Card>
    </Box>
  );
}
