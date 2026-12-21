import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Box, Checkbox, FormControlLabel, MenuItem, Typography } from '@mui/material';
import { ChevronLeft, ChevronRight, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { FormField } from '../components/ui/FormField';
import { ErrorState, LoadingState } from '../components/ui/States';
import {
  closeClinicClosure,
  closeDoctorSchedule,
  createClinicClosure,
  createDoctorSchedule,
  deleteClinicClosure,
  deleteDoctorSchedule,
  getAppointments,
  getClinicClosures,
  getDoctorSchedules,
  reopenClinicClosure,
  reopenDoctorSchedule,
  updateDoctorSchedule,
  type Appointment,
  type AppointmentDoctor,
  type ClinicClosure,
  type DoctorSchedule,
  type DoctorScheduleInput,
} from '../services/api';

const DAY = 24 * 60 * 60 * 1000;

function todayInManila() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

function shiftDate(date: string, days: number) {
  const shifted = new Date(`${date}T00:00:00Z`);
  shifted.setUTCDate(shifted.getUTCDate() + days);
  return shifted.toISOString().slice(0, 10);
}

function mondayOf(date: string) {
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  return shiftDate(date, weekday === 0 ? -6 : 1 - weekday);
}

function localDate(value: string) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(value));
}

function localTime(value: string) {
  return new Date(value).toLocaleTimeString('en-PH', { timeZone: 'Asia/Manila', hour: 'numeric', minute: '2-digit' });
}

function dayDifference(first: string, second: string) {
  return (new Date(`${second}T00:00:00Z`).getTime() - new Date(`${first}T00:00:00Z`).getTime()) / DAY;
}

function dateTime(date: string, time: string) {
  return new Date(`${date}T${time}:00+08:00`).toISOString();
}

function errorText(error: unknown, fallback: string) {
  const message = (error as { response?: { data?: { message?: string | string[] } } })?.response?.data?.message;
  return Array.isArray(message) ? message.join(' ') : message || fallback;
}

function appliesOn(schedule: DoctorSchedule, date: string) {
  const firstDate = localDate(schedule.startsAt);
  const difference = dayDifference(firstDate, date);
  if (difference < 0 || (schedule.recursWeekly ? difference % 7 !== 0 : difference !== 0)) return false;
  return !schedule.recurrenceEndsAt || date <= localDate(schedule.recurrenceEndsAt);
}

function closureAppliesOn(closure: ClinicClosure, date: string) {
  return new Date(closure.startsAt) < new Date(`${shiftDate(date, 1)}T00:00:00+08:00`)
    && new Date(closure.endsAt) > new Date(`${date}T00:00:00+08:00`);
}

function schedulePayload(draft: {
  doctorId: string;
  date: string;
  start: string;
  end: string;
  recursWeekly: boolean;
  recurrenceEndsAt: string;
}): DoctorScheduleInput {
  return {
    doctorId: draft.doctorId,
    startsAt: dateTime(draft.date, draft.start),
    endsAt: dateTime(draft.date, draft.end),
    recursWeekly: draft.recursWeekly,
    ...(draft.recursWeekly && draft.recurrenceEndsAt
      ? { recurrenceEndsAt: draft.recurrenceEndsAt }
      : {}),
  };
}

function scheduleValidationError(draft: { date: string; start: string; end: string; recursWeekly: boolean; recurrenceEndsAt: string }) {
  if (!draft.date || !draft.start || !draft.end) return '';
  const today = todayInManila();
  if (draft.date < today) return 'Choose today or a future clinic date.';
  if (draft.start >= draft.end) return 'End time must be later than the start time.';
  if (new Date(dateTime(draft.date, draft.start)).getTime() <= Date.now()) {
    return 'That start time has already passed in Philippine time. Choose a later time or another date.';
  }
  if (draft.recursWeekly && draft.recurrenceEndsAt && draft.recurrenceEndsAt < draft.date) {
    return 'Repeat-until date must be on or after the first clinic date.';
  }
  return '';
}

export function DoctorSchedulesPanel({ doctors, canManage }: { doctors: AppointmentDoctor[]; canManage: boolean }) {
  const queryClient = useQueryClient();
  const [weekStart, setWeekStart] = useState(() => mondayOf(todayInManila()));
  const weekEnd = shiftDate(weekStart, 6);
  const weekDates = Array.from({ length: 7 }, (_, index) => shiftDate(weekStart, index));
  const [draft, setDraft] = useState({ doctorId: '', date: '', start: '', end: '', recursWeekly: false, recurrenceEndsAt: '' });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [closureDraft, setClosureDraft] = useState({ title: '', type: 'HOLIDAY' as ClinicClosure['type'], from: '', through: '' });
  const [closureError, setClosureError] = useState('');
  const sessions = useQuery({ queryKey: ['doctor-schedules', weekStart, weekEnd], queryFn: () => getDoctorSchedules({ from: weekStart, to: weekEnd }) });
  const closures = useQuery({ queryKey: ['clinic-closures', weekStart, weekEnd], queryFn: () => getClinicClosures({ from: weekStart, to: weekEnd }) });
  const appointments = useQuery({ queryKey: ['appointments-week', weekStart, weekEnd], queryFn: () => getAppointments({ from: weekStart, to: weekEnd }) });
  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['doctor-schedules'] }),
      queryClient.invalidateQueries({ queryKey: ['clinic-closures'] }),
      queryClient.invalidateQueries({ queryKey: ['doctor-availability'] }),
      queryClient.invalidateQueries({ queryKey: ['appointments'] }),
      queryClient.invalidateQueries({ queryKey: ['appointments-week'] }),
    ]);
  };
  const saveSchedule = useMutation({
    mutationFn: () => editingId
      ? updateDoctorSchedule(editingId, schedulePayload(draft))
      : createDoctorSchedule(schedulePayload(draft)),
    onSuccess: async () => {
      setDraft({ doctorId: '', date: '', start: '', end: '', recursWeekly: false, recurrenceEndsAt: '' });
      setEditingId(null);
      await refresh();
    },
  });
  const disableSchedule = useMutation({ mutationFn: closeDoctorSchedule, onSuccess: refresh });
  const enableSchedule = useMutation({ mutationFn: reopenDoctorSchedule, onSuccess: refresh });
  const removeSchedule = useMutation({ mutationFn: deleteDoctorSchedule, onSuccess: refresh });
  const saveClosure = useMutation({
    mutationFn: () => createClinicClosure({
      title: closureDraft.title.trim(),
      type: closureDraft.type,
      startsAt: dateTime(closureDraft.from, '00:00'),
      endsAt: dateTime(shiftDate(closureDraft.through, 1), '00:00'),
    }),
    onSuccess: async () => {
      setClosureDraft({ title: '', type: 'HOLIDAY', from: '', through: '' });
      setClosureError('');
      await refresh();
    },
    onError: error => setClosureError(errorText(error, 'Unable to save the clinic closure.')),
  });
  const disableClosure = useMutation({ mutationFn: closeClinicClosure, onSuccess: refresh });
  const enableClosure = useMutation({ mutationFn: reopenClinicClosure, onSuccess: refresh });
  const removeClosure = useMutation({ mutationFn: deleteClinicClosure, onSuccess: refresh });
  const scheduleError = scheduleValidationError(draft);
  const scheduleValid = Boolean(draft.doctorId && draft.date && draft.start && draft.end && !scheduleError);
  const closureValid = Boolean(closureDraft.title.trim() && closureDraft.from && closureDraft.through && closureDraft.through >= closureDraft.from);
  const schedules = sessions.data ?? [];
  const closureList = closures.data ?? [];
  const weekAppointments = appointments.data ?? [];
  const mutationError = saveSchedule.error || disableSchedule.error || enableSchedule.error || removeSchedule.error
    || disableClosure.error || enableClosure.error || removeClosure.error;

  function editSchedule(schedule: DoctorSchedule, occurrenceDate: string) {
    setEditingId(schedule.id);
    setDraft({
      doctorId: schedule.doctorId,
      date: schedule.recursWeekly ? occurrenceDate : localDate(schedule.startsAt),
      start: new Date(schedule.startsAt).toLocaleTimeString('en-GB', { timeZone: 'Asia/Manila', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }),
      end: new Date(schedule.endsAt).toLocaleTimeString('en-GB', { timeZone: 'Asia/Manila', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }),
      recursWeekly: schedule.recursWeekly,
      recurrenceEndsAt: schedule.recurrenceEndsAt ? localDate(schedule.recurrenceEndsAt) : '',
    });
    saveSchedule.reset();
  }

  function cancelEdit() {
    setEditingId(null);
    setDraft({ doctorId: '', date: '', start: '', end: '', recursWeekly: false, recurrenceEndsAt: '' });
    saveSchedule.reset();
  }

  return (
    <Card title="Weekly schedule" description="Review appointments, doctor availability, holidays, and clinic closures in Philippine time.">
      <Box sx={{ p: 2.5, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
        <Typography variant="subtitle2">
          {new Date(`${weekStart}T00:00:00+08:00`).toLocaleDateString('en-PH', { timeZone: 'Asia/Manila', month: 'long', day: 'numeric' })}
          {' – '}
          {new Date(`${weekEnd}T00:00:00+08:00`).toLocaleDateString('en-PH', { timeZone: 'Asia/Manila', year: 'numeric', month: 'long', day: 'numeric' })}
        </Typography>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button variant="secondary" aria-label="Previous week" onClick={() => setWeekStart(shiftDate(weekStart, -7))}><ChevronLeft size={16} />Previous</Button>
          <Button variant="secondary" onClick={() => setWeekStart(mondayOf(todayInManila()))}>This week</Button>
          <Button variant="secondary" aria-label="Next week" onClick={() => setWeekStart(shiftDate(weekStart, 7))}>Next<ChevronRight size={16} /></Button>
        </Box>
      </Box>

      {canManage && (
        <Box component="form" onSubmit={event => { event.preventDefault(); if (scheduleValid && !saveSchedule.isPending) saveSchedule.mutate(); }} sx={{ display: 'grid', gap: 1.5, px: 2.5, pb: 2.5, gridTemplateColumns: { xs: '1fr', md: 'repeat(4, minmax(0, 1fr))' }, alignItems: 'center' }}>
          <FormField select label="Schedule doctor" required value={draft.doctorId} onChange={event => setDraft({ ...draft, doctorId: event.target.value })}>
            {doctors.map(doctor => <MenuItem key={doctor.id} value={doctor.id}>{doctor.displayName}</MenuItem>)}
          </FormField>
          <FormField label="Clinic date" type="date" required value={draft.date} onChange={event => setDraft({ ...draft, date: event.target.value })} slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: todayInManila() } }} />
          <FormField label="Start time" type="time" required value={draft.start} onChange={event => setDraft({ ...draft, start: event.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
          <FormField label="End time" type="time" required value={draft.end} onChange={event => setDraft({ ...draft, end: event.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
          <FormControlLabel control={<Checkbox checked={draft.recursWeekly} onChange={event => setDraft({ ...draft, recursWeekly: event.target.checked, recurrenceEndsAt: event.target.checked ? draft.recurrenceEndsAt : '' })} />} label="Repeat weekly" />
          {draft.recursWeekly && <FormField label="Repeat until (optional)" type="date" value={draft.recurrenceEndsAt} onChange={event => setDraft({ ...draft, recurrenceEndsAt: event.target.value })} slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: draft.date || todayInManila() } }} />}
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Button type="submit" disabled={!scheduleValid} loading={saveSchedule.isPending}><Plus size={15} />{editingId ? 'Save schedule' : 'Add availability'}</Button>
            {editingId && <Button variant="secondary" onClick={cancelEdit}>Cancel edit</Button>}
          </Box>
        </Box>
      )}
      {canManage && scheduleError && <Alert severity="warning" sx={{ mx: 2.5, mb: 2 }}>
        {scheduleError}
      </Alert>}
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', px: 2.5, pb: 2 }}>
        Availability repeats every 15 minutes for booking. Weekly rules repeat on the selected weekday until disabled or the optional end date.
      </Typography>

      {canManage && <Box component="form" onSubmit={event => { event.preventDefault(); if (closureValid && !saveClosure.isPending) saveClosure.mutate(); }} sx={{ display: 'grid', gap: 1.5, px: 2.5, pb: 2.5, gridTemplateColumns: { xs: '1fr', md: '2fr 1fr 1fr 1fr auto' }, alignItems: 'center' }}>
        <FormField label="Holiday or closure name" required value={closureDraft.title} onChange={event => setClosureDraft({ ...closureDraft, title: event.target.value })} placeholder="Campus holiday" />
        <FormField select label="Closure type" value={closureDraft.type} onChange={event => setClosureDraft({ ...closureDraft, type: event.target.value as ClinicClosure['type'] })}>
          <MenuItem value="HOLIDAY">Holiday</MenuItem><MenuItem value="CLINIC_CLOSURE">Clinic closure</MenuItem>
        </FormField>
        <FormField label="From date" type="date" required value={closureDraft.from} onChange={event => setClosureDraft({ ...closureDraft, from: event.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
        <FormField label="Through date" type="date" required value={closureDraft.through} onChange={event => setClosureDraft({ ...closureDraft, through: event.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
        <Button type="submit" disabled={!closureValid} loading={saveClosure.isPending}>Add closure</Button>
      </Box>}

      {(saveSchedule.isError || mutationError || closureError) && <Alert severity="error" sx={{ mx: 2.5, mb: 2 }}>
        {closureError || errorText(saveSchedule.error || mutationError, 'Unable to update the schedule.')}
      </Alert>}
      {sessions.isLoading || closures.isLoading || appointments.isLoading ? <LoadingState label="Loading weekly schedule..." /> : null}
      {sessions.isError ? <ErrorState message="Unable to load weekly doctor schedules." onRetry={() => void sessions.refetch()} /> : null}
      {closures.isError ? <ErrorState message="Unable to load clinic closures." onRetry={() => void closures.refetch()} /> : null}
      {appointments.isError ? <ErrorState message="Unable to load weekly appointments." onRetry={() => void appointments.refetch()} /> : null}

      {!sessions.isLoading && !closures.isLoading && !appointments.isLoading && (
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(220px, 1fr))', overflowX: 'auto', borderTop: 1, borderColor: 'divider' }}>
          {weekDates.map(date => {
            const daySchedules = schedules.filter(schedule => appliesOn(schedule, date));
            const dayClosures = closureList.filter(closure => closureAppliesOn(closure, date));
            const dayAppointments = weekAppointments.filter(appointment => localDate(appointment.scheduledAt) === date);
            return <Box key={date} sx={{ minHeight: 230, p: 1.5, borderRight: 1, borderColor: 'divider', '&:last-child': { borderRight: 0 } }}>
              <Typography variant="subtitle2" sx={{ mb: 1 }}>{new Date(`${date}T00:00:00+08:00`).toLocaleDateString('en-PH', { timeZone: 'Asia/Manila', weekday: 'short', month: 'short', day: 'numeric' })}</Typography>
              {dayClosures.map(closure => <Box key={closure.id} sx={{ mb: 1, p: 1, bgcolor: closure.isActive ? 'error.50' : 'grey.100', borderRadius: 1 }}>
                <Typography variant="caption" sx={{ fontWeight: 700 }}>{closure.title} {!closure.isActive && '(disabled)'}</Typography>
                <Typography variant="caption" sx={{ display: 'block' }} color="text.secondary">{closure.type === 'HOLIDAY' ? 'Holiday' : 'Clinic closure'}</Typography>
                {canManage && <Box sx={{ display: 'flex', gap: 0.5, mt: 0.5 }}>
                  <Button variant="secondary" disabled={disableClosure.isPending || enableClosure.isPending} onClick={() => (closure.isActive ? disableClosure : enableClosure).mutate(closure.id)}>{closure.isActive ? 'Disable' : 'Enable'}</Button>
                  <Button variant="secondary" disabled={removeClosure.isPending} onClick={() => { if (window.confirm(`Delete "${closure.title}"?`)) removeClosure.mutate(closure.id); }}><Trash2 size={14} />Delete</Button>
                </Box>}
              </Box>)}
              {daySchedules.map(schedule => <Box key={schedule.id} sx={{ mb: 1, p: 1, bgcolor: schedule.isActive ? 'primary.50' : 'grey.100', borderRadius: 1 }}>
                <Typography variant="caption" sx={{ fontWeight: 700 }}>{schedule.doctor.displayName}</Typography>
                <Typography variant="caption" sx={{ display: 'block' }}>{localTime(schedule.startsAt)} – {localTime(schedule.endsAt)}{schedule.recursWeekly ? ' · Weekly' : ''}</Typography>
                {!schedule.isActive && <Typography variant="caption" sx={{ display: 'block' }} color="text.secondary">Disabled</Typography>}
                {canManage && <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, mt: 0.5 }}>
                  <Button variant="secondary" onClick={() => editSchedule(schedule, date)}><Pencil size={14} />Edit</Button>
                  <Button variant="secondary" disabled={disableSchedule.isPending || enableSchedule.isPending} onClick={() => (schedule.isActive ? disableSchedule : enableSchedule).mutate(schedule.id)}>{schedule.isActive ? 'Disable' : <><RotateCcw size={14} />Enable</>}</Button>
                  <Button variant="secondary" disabled={removeSchedule.isPending} onClick={() => { if (window.confirm('Delete this doctor schedule?')) removeSchedule.mutate(schedule.id); }}><Trash2 size={14} />Delete</Button>
                </Box>}
              </Box>)}
              {dayAppointments.map(appointment => <AppointmentBlock key={appointment.id} appointment={appointment} />)}
              {!dayClosures.length && !daySchedules.length && !dayAppointments.length && <Typography variant="caption" color="text.secondary">No clinic activity.</Typography>}
            </Box>;
          })}
        </Box>
      )}
    </Card>
  );
}

function AppointmentBlock({ appointment }: { appointment: Appointment }) {
  return <Box sx={{ mb: 1, p: 1, bgcolor: 'success.50', borderRadius: 1 }}>
    <Typography variant="caption" sx={{ fontWeight: 700 }}>{localTime(appointment.scheduledAt)} · {appointment.patient.firstName} {appointment.patient.lastName}</Typography>
    <Typography variant="caption" sx={{ display: 'block' }} color="text.secondary">{appointment.assignedTo?.displayName || 'Unassigned doctor'} · {appointment.purpose}</Typography>
  </Box>;
}
