import { RecordCard } from '../components/ui/RecordCard';
import { PatientSummary } from '../components/ui/PatientSummary';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { requestErrorMessage } from '../services/request-errors';
import { ClipboardCheck, Plus } from 'lucide-react';
import { useState } from 'react';
import { Alert, Avatar, Box, Typography } from '@mui/material';
import { PatientPicker } from '../components/PatientPicker';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { EmptyState, ErrorState, LoadingState, MutationFeedback } from '../components/ui/States';
import { useUnsavedChanges } from '../hooks/useUnsavedChanges';
import { clinicToday, fieldError } from '../services/form-validation';
import { FormField } from '../components/ui/FormField';
import { PageHeader } from '../components/ui/PageHeader';
import { createScreening, getScreenings } from '../services/api';

export function ScreeningsPage() {
  const queryClient = useQueryClient();
  const screenings = useQuery({ queryKey: ['screenings'], queryFn: getScreenings });
  const [form, setForm] = useState({
    patientId: '',
    screeningType: '',
    screenedAt: '',
    result: '',
    findings: '',
  });
  useUnsavedChanges(Object.values(form).some(Boolean));
  const dateError = form.screenedAt > clinicToday() ? 'Screening date cannot be in the future.' : undefined;
  const save = useMutation({
    mutationFn: () =>
      createScreening({ ...form, screenedAt: new Date(form.screenedAt).toISOString() }),
    onSuccess: () => {
      setForm({ patientId: '', screeningType: '', screenedAt: '', result: '', findings: '' });
      void queryClient.invalidateQueries({ queryKey: ['screenings'] });
    },
  });
  if (screenings.isLoading) return <LoadingState label="Loading screening records..." />;
  if (screenings.isError) return <ErrorState error={screenings.error} message="Unable to load screening records." onRetry={() => void screenings.refetch()} retrying={screenings.isFetching} />;
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      <MutationFeedback open={save.isSuccess} message="Screening recorded." onClose={() => save.reset()} />
      <PageHeader
        eyebrow="Health records"
        title="Health screening"
        description="Record clinic screening results and recommendations."
        action={
          <Badge variant="neutral">
            <ClipboardCheck size={14} />
            {screenings.data?.length ?? 0} records
          </Badge>
        }
      />
      <Card title="Record screening" description="Record the result and relevant findings.">
        <Box
          component="form"
          sx={{
            display: 'grid',
            gap: 1.5,
            p: 2.5,
            gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)' },
          }}
          onSubmit={(event) => {
            event.preventDefault();
            if (!form.patientId || !form.screeningType.trim() || !form.result.trim() || !form.screenedAt || dateError || save.isPending) return;
            save.mutate();
          }}
        >
          <PatientPicker
            value={form.patientId}
            onChange={(patientId) => setForm((current) => ({ ...current, patientId }))}
          />
          <FormField
            required
            fullWidth
            size="small"
            label="Screening type"
            error={fieldError(save.error, 'screeningType')}
            value={form.screeningType}
            onChange={(event) => setForm({ ...form, screeningType: event.target.value })}
            placeholder="Annual physical"
          />
          <FormField
            required
            fullWidth
            size="small"
            label="Date screened"
            type="date"
            max={clinicToday()}
            error={dateError ?? fieldError(save.error, 'screenedAt')}
            value={form.screenedAt}
            onChange={(event) => setForm({ ...form, screenedAt: event.target.value })}
            slotProps={{ inputLabel: { shrink: true } }}
          />
          <FormField
            required
            fullWidth
            size="small"
            label="Result"
            error={fieldError(save.error, 'result')}
            value={form.result}
            onChange={(event) => setForm({ ...form, result: event.target.value })}
            placeholder="Cleared"
          />
          <FormField
            fullWidth
            multiline
            minRows={3}
            label="Findings"
            sx={{ gridColumn: { sm: '1 / -1' } }}
            value={form.findings}
            onChange={(event) => setForm({ ...form, findings: event.target.value })}
          />
          <Box sx={{ gridColumn: { sm: '1 / -1' } }}>
            <Button type="submit" loading={save.isPending} disabled={!form.patientId || Boolean(dateError)}>
              <Plus className="h-4 w-4" />
              Save screening
            </Button>
          </Box>
          {save.isError && (
            <Alert severity="error" sx={{ gridColumn: '1 / -1' }}>
              {requestErrorMessage(save.error, 'Unable to save this screening. Review the required fields and date.')}
            </Alert>
          )}
        </Box>
      </Card>
      <Card title="Screening records" description="Recent health screening results.">
        {screenings.data?.length ? (
          <Box>
            {screenings.data.map((record) => (
              <RecordCard key={record.id}
                icon={<Avatar
                    sx={{ width: 36, height: 36, bgcolor: 'primary.50', color: 'primary.main' }}
                  >
                    <ClipboardCheck size={18} />
                  </Avatar>}
                action={<Badge variant="neutral">{record.result}</Badge>}>
                <PatientSummary patient={record.patient} detail={<>{record.screeningType} ·{' '}
                      {new Date(record.screenedAt).toLocaleDateString()}</>} />
              </RecordCard>
            ))}
          </Box>
        ) : (
          <EmptyState inline title="No screening records yet." />
        )}
      </Card>
    </Box>
  );
}
