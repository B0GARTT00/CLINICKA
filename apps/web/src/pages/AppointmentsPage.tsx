import { requestErrorMessage as getErrorMessage } from '../services/request-errors';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useUnsavedChanges } from '../hooks/useUnsavedChanges';
import { fieldError } from '../services/form-validation';
import { CalendarDays, Check, ExternalLink, Plus, UserX, X } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Alert from '@mui/material/Alert';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import { useAuth } from '../hooks/useAuth';
import { permissionsForRoles } from '../auth/authorization';
import { DoctorSchedulesPanel } from './DoctorSchedulesPanel';
import Box from '@mui/material/Box';
import { PatientPicker } from '../components/PatientPicker';
import { Badge } from '../components/ui/Badge';
import { StatusChip } from '../components/ui/StatusChip';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { EmptyState, ErrorState, LoadingState, MutationFeedback } from '../components/ui/States';
import { FormField } from '../components/ui/FormField';
import { PageHeader } from '../components/ui/PageHeader';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import {
  cancelAppointment,
  createAppointment,
  getAppointments,
  getAppointmentDoctors,
  getDoctorAvailability,
  getTodayAppointments,
  markAppointmentNoShow,
  openAppointmentVisit,
  type Appointment,
  updateAppointmentStatus,
} from '../services/api';

export function AppointmentsPage() {
  const queryClient = useQueryClient();
  const auth = useAuth();
  const navigate = useNavigate();
  const canManage = permissionsForRoles(auth.user?.roles || []).has('appointments.manage');
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const [month, setMonth] = useState(today.slice(0, 7));
  const [form, setForm] = useState({
    patientId: '',
    assignedToId: '',
    date: '',
    scheduledAt: '',
    purpose: '',
    durationMins: '30',
  });
  const [checkInRedirectError, setCheckInRedirectError] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [cancellationReason, setCancellationReason] = useState('');
  useUnsavedChanges(Boolean(form.patientId || form.assignedToId || form.purpose || form.durationMins !== '30' || cancellationReason));
  const appointments = useQuery({ queryKey: ['appointments', 'today'], queryFn: getTodayAppointments, refetchInterval: 30_000 });
  const doctors = useQuery({ queryKey: ['appointment-doctors'], queryFn: getAppointmentDoctors });
  const duration = Number(form.durationMins);
  const validDuration = Number.isInteger(duration) && duration >= 10 && duration <= 240;
  const endOfMonth = /^\d{4}-\d{2}$/.test(month) ? new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate() : 0;
  const availability = useQuery({ queryKey: ['doctor-availability', form.assignedToId, month, duration, form.patientId],
    queryFn: () => getDoctorAvailability({ doctorId: form.assignedToId, from: month + '-01', to: month + '-' + endOfMonth, durationMins: duration, patientId: form.patientId || undefined }),
    enabled: canManage && Boolean(form.assignedToId && endOfMonth && validDuration), refetchInterval: 15_000,
  });
  const days = availability.data?.days || [];
  const starts = days.find(day => day.date === form.date)?.starts || [];
  const validSlot = starts.includes(form.scheduledAt);
  const create = useMutation({
    mutationFn: () =>
      createAppointment({
        patientId: form.patientId,
        assignedToId: form.assignedToId,
        purpose: form.purpose,
        durationMins: Number(form.durationMins),
        scheduledAt: new Date(form.scheduledAt).toISOString(),
      }),
    onError: () => { void queryClient.invalidateQueries({ queryKey: ['doctor-availability'] }); },
    onSuccess: () => {
      setForm({ patientId: '', assignedToId: '', date: '', scheduledAt: '', purpose: '', durationMins: '30' });
      void queryClient.invalidateQueries({ queryKey: ['appointments'] });
      void queryClient.invalidateQueries({ queryKey: ['appointments-week'] });
      void queryClient.invalidateQueries({ queryKey: ['doctor-availability'] });
    },
  });
  const updateStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: Appointment['status'] }) =>
      updateAppointmentStatus(id, status),
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ['appointments'] }); await queryClient.invalidateQueries({ queryKey: ['appointments-week'] }); await queryClient.invalidateQueries({ queryKey: ['doctor-availability'] }); },
  });
  const checkIn = useMutation({
    mutationFn: (id: string) => openAppointmentVisit(id),
    onSuccess: (result) => {
      if (!result.visit?.id) {
        setCheckInRedirectError('The appointment was checked in, but the visit record could not be opened. Refresh the page and try again.');
        return;
      }
      setCheckInRedirectError(null);
      navigate(`/clinic/visits/${result.visit.id}`);
      void queryClient.invalidateQueries({ queryKey: ['appointments'] });
      void queryClient.invalidateQueries({ queryKey: ['appointments-week'] });
      void queryClient.invalidateQueries({ queryKey: ['active-visits'] });
    },
  });
  const cancel = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason?: string }) => cancelAppointment(id, reason),
    onSuccess: async () => {
      setCancellingId(null);
      setCancellationReason('');
      await queryClient.invalidateQueries({ queryKey: ['appointments'] });
      await queryClient.invalidateQueries({ queryKey: ['appointments-week'] });
    },
  });
  const noShow = useMutation({
    mutationFn: (id: string) => markAppointmentNoShow(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['appointments'] });
      await queryClient.invalidateQueries({ queryKey: ['appointments-week'] });
    },
  });

  if (appointments.isLoading) return <LoadingState label="Loading appointments..." />;
  if (appointments.isError) return <ErrorState error={appointments.error} message="Unable to load appointments." onRetry={() => void appointments.refetch()} retrying={appointments.isFetching} />;

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      <MutationFeedback open={create.isSuccess} message="Appointment scheduled successfully." onClose={() => create.reset()} />
      <MutationFeedback open={updateStatus.isSuccess} message="Appointment status updated." onClose={() => updateStatus.reset()} />
      <PageHeader
        eyebrow="Clinic scheduling"
        title="Today's appointments"
        description="Confirm arrivals, start or reopen the linked visit, and retain each appointment outcome with its clinical visit."
        action={
          <Badge variant="success">
            <CalendarDays size={14} />
            {appointments.data?.length ?? 0} today
          </Badge>
        }
      />

      <DoctorSchedulesPanel doctors={doctors.data || []} canManage={canManage} />
      {canManage && <Card
        title="Schedule appointment"
        description="Choose a patient, doctor, available date, and time. All clinic times are Philippine time."
      >
        {updateStatus.isError && <Alert severity="error" sx={{ mx: 2.5, mt: 2 }}>{getErrorMessage(updateStatus.error, 'Unable to update the appointment status. Please try again.')}</Alert>}
        <Box
          component="form"
          sx={{
            display: 'grid',
            gridTemplateColumns: {
              xs: '1fr',
              sm: '1fr 1fr',
              lg: 'repeat(3, minmax(0, 1fr))',
            },
            gap: 1.5,
            alignItems: 'center',
            p: 2.5,
          }}
          onSubmit={(event) => {
            event.preventDefault();
            if (!form.patientId || !validSlot || !form.assignedToId || !validDuration || !form.purpose.trim() || create.isPending) return;
            create.mutate();
          }}
        >
          <PatientPicker
            value={form.patientId}
            onChange={(patientId) => setForm((current) => ({ ...current, patientId, scheduledAt: '' }))}
          />
          <FormField select required size="small" label="Doctor or dentist" value={form.assignedToId} onChange={event => setForm({ ...form, assignedToId: event.target.value, date: '', scheduledAt: '' })}>
            {(doctors.data || []).map(doctor => <MenuItem key={doctor.id} value={doctor.id}>{doctor.displayName}</MenuItem>)}
          </FormField>
          <FormField required size="small" type="month" label="Availability month" value={month} onChange={event => { setMonth(event.target.value); setForm({ ...form, date: '', scheduledAt: '' }); }} slotProps={{ inputLabel: { shrink: true } }} />
          <FormField select required size="small" label="Available date" value={form.date} disabled={!form.assignedToId || availability.isFetching || !days.length} onChange={event => setForm({ ...form, date: event.target.value, scheduledAt: '' })}>
            {days.map(day => <MenuItem key={day.date} value={day.date}>{new Date(day.date + 'T00:00:00+08:00').toLocaleDateString('en-PH', { timeZone: 'Asia/Manila', weekday: 'short', month: 'short', day: 'numeric' })} · {day.starts.length} times</MenuItem>)}
          </FormField>
          <FormField select required size="small" label="Available time" value={form.scheduledAt} disabled={!form.date || availability.isFetching} onChange={event => setForm({ ...form, scheduledAt: event.target.value })}>
            {starts.map(time => <MenuItem key={time} value={time}>{new Date(time).toLocaleTimeString('en-PH', { timeZone: 'Asia/Manila', hour: 'numeric', minute: '2-digit' })}</MenuItem>)}
          </FormField>
          <FormField
            required
            size="small"
            label="Purpose"
            error={fieldError(create.error, 'purpose')}
            value={form.purpose}
            onChange={(event) => setForm({ ...form, purpose: event.target.value })}
            placeholder="Medical consultation"
          />
          <FormField
            required
            size="small"
            type="number"
            label="Minutes"
            error={form.durationMins && !validDuration ? 'Enter a whole number from 10 to 240.' : fieldError(create.error, 'durationMins')}
            value={form.durationMins}
            onChange={(event) => setForm({ ...form, durationMins: event.target.value, date: '', scheduledAt: '' })}
            slotProps={{ htmlInput: { min: '10', max: '240' } }}
          />
          <Button type="submit" loading={create.isPending} disabled={!form.patientId || !validSlot || !validDuration || !form.purpose.trim()}>
            <Plus className="h-4 w-4" />
            Schedule
          </Button>
        </Box>
        {doctors.isError && <ErrorState error={doctors.error} message="Unable to load doctors." onRetry={() => void doctors.refetch()} />}
        {doctors.data?.length === 0 && <Alert severity="info" sx={{ m: 2.5 }}>No active doctor or dentist accounts are available.</Alert>}
        {availability.isError && <ErrorState error={availability.error} message="Unable to load available times." onRetry={() => void availability.refetch()} />}
        {form.assignedToId && !availability.isFetching && !availability.isError && !days.length && <Alert severity="info" sx={{ m: 2.5 }}>No available appointments for this clinician in the selected month. Check another month or enter their clinic hours in the weekly schedule.</Alert>}
        {create.isError && (
          <Alert severity="error" sx={{ mx: 2.5, mb: 2 }}>
            {getErrorMessage(create.error, 'Unable to schedule appointment. The time may have just been booked; refresh available times and try again.')}
          </Alert>
        )}
      </Card>}

      <Card
        title="Today's handoff and history"
        description="Each row keeps the appointment outcome and its linked clinic visit together."
      >
        {(checkIn.isError || cancel.isError || noShow.isError) && (
          <Alert severity="error" sx={{ mx: 2.5, mt: 2 }}>
            {getErrorMessage(checkIn.error || cancel.error || noShow.error, 'Unable to update this appointment.')}
          </Alert>
        )}
      {checkInRedirectError && <Alert severity="warning" sx={{ mx: 2.5, mt: 2 }}>{checkInRedirectError}</Alert>}
        {appointments.data?.length ? (
          <div className="divide-y divide-medical-100">
            {appointments.data.map((appointment) => (
              <div
                className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                key={appointment.id}
              >
                <div>
                  <p className="text-[13px] font-semibold text-medical-900">
                    {appointment.patient.firstName} {appointment.patient.lastName}
                  </p>
                  <p className="mt-1 text-[11px] text-medical-500">
                    {appointment.patient.patientNumber} · {appointment.purpose} ·{' '}
                    {appointment.assignedTo?.displayName || 'Unassigned doctor'} · {new Date(appointment.scheduledAt).toLocaleString('en-PH', { timeZone: 'Asia/Manila' })}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusChip state={appointment.status} />
                  {appointment.visits?.[0] && <StatusChip state={appointment.visits[0].status} />}
                  {canManage && appointment.status === 'PENDING' && (
                    <>
                      <Button
                        variant="secondary"
                        onClick={() =>
                          updateStatus.mutate({ id: appointment.id, status: 'APPROVED' })
                        }
                      >
                        <Check className="h-4 w-4" />
                        Approve
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={() => setCancellingId(appointment.id)}
                      >
                        <X className="h-4 w-4" />
                        Cancel
                      </Button>
                    </>
                  )}
                  {canManage && appointment.status === 'APPROVED' && (
                    <>
                      <Button variant="secondary" onClick={() => updateStatus.mutate({ id: appointment.id, status: 'CONFIRMED' })}>
                        <Check className="h-4 w-4" /> Confirm
                      </Button>
                      <Button variant="secondary" onClick={() => setCancellingId(appointment.id)}><X className="h-4 w-4" /> Cancel</Button>
                    </>
                  )}
                  {canManage && appointment.status === 'CONFIRMED' && (
                    <>
                      <Button variant="secondary" onClick={() => setCancellingId(appointment.id)}><X className="h-4 w-4" /> Cancel</Button>
                      <Button variant="secondary" onClick={() => noShow.mutate(appointment.id)} disabled={noShow.isPending}><UserX className="h-4 w-4" /> No-show</Button>
                    </>
                  )}
                  {appointment.visits?.[0] ? (
                    <Button variant="secondary" onClick={() => navigate(`/clinic/visits/${appointment.visits![0].id}`)}>
                      <ExternalLink className="h-4 w-4" /> Open visit
                    </Button>
                  ) : null}
                  {(appointment.status === 'APPROVED' || appointment.status === 'CONFIRMED') && (
                    <Button
                      onClick={() => {
                        checkIn.reset();
                        checkIn.mutate(appointment.id);
                      }}
                      disabled={checkIn.isPending}
                    >
                      Check in &amp; open visit
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState title="No upcoming appointments" description="Use the scheduling form above to book the next clinic appointment." />
        )}
      </Card>
      <ConfirmDialog open={Boolean(cancellingId)} onClose={() => setCancellingId(null)}
        title="Cancel appointment" description="This records the cancellation in the appointment history. No clinic visit will be started."
        maxWidth="sm" cancelLabel="Keep appointment" confirmLabel="Cancel appointment" variant="danger"
        isConfirmLoading={cancel.isPending} allowCancelWhileLoading actionsClassName="mt-4 flex justify-end gap-2"
        onConfirm={() => cancellingId && cancel.mutate({ id: cancellingId, reason: cancellationReason.trim() || undefined })}>
        <TextField fullWidth autoFocus multiline minRows={3} label="Cancellation reason" value={cancellationReason} onChange={(event) => setCancellationReason(event.target.value)} helperText="Optional, but helpful for the patient record." />
      </ConfirmDialog>
    </Box>
  );
}
