import { requestErrorMessage as errorMessage } from '../services/request-errors';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Alert, Box, MenuItem, Typography } from '@mui/material';
import { permissionsForRoles } from '../auth/authorization';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { ErrorState, LoadingState, MutationFeedback } from '../components/ui/States';
import { FormField } from '../components/ui/FormField';
import { PageHeader } from '../components/ui/PageHeader';
import { StatusChip } from '../components/ui/StatusChip';
import { useAuth } from '../hooks/useAuth';
import { confirmDiscard, hasDraftChanges, useUnsavedChanges } from '../hooks/useUnsavedChanges';
import { dateRangeError, fieldError, requireValid } from '../services/form-validation';
import {
  archiveAnnouncement, createAnnouncement, getAcademicCatalog, getAnnouncementHistory, getAnnouncements,
  publishAnnouncement, setAnnouncementRead, updateAnnouncement, type Announcement,
} from '../services/api';

const emptyForm = { title: '', body: '', audience: 'ALL', departmentId: '', programId: '', scheduledAt: '', expiresAt: '' };
const audiences = ['ALL', 'STUDENT', 'FACULTY_STAFF', 'CLINIC_STAFF'];
const eventLabels: Record<string, string> = {
  ANNOUNCEMENT_CREATED: 'Created', ANNOUNCEMENT_PUBLISHED: 'Published', UPDATE: 'Edited', ARCHIVE: 'Archived',
};
const displayDate = (date: string) => new Date(date).toLocaleString('en-PH', { timeZone: 'Asia/Manila' });
const clinicInput = (date?: string | null) => date ? new Date(new Date(date).getTime() + 8 * 3_600_000).toISOString().slice(0, 19) : '';
const fromClinicInput = (date: string) => date ? new Date(date + '+08:00').toISOString() : null;

export function AnnouncementsPage() {
  const { user } = useAuth();
  const canManage = permissionsForRoles(user?.roles ?? []).has('announcements.manage');
  const [publisherView, setPublisherView] = useState(true);
  const manage = canManage && publisherView;
  const queryClient = useQueryClient();
  const [form, setForm] = useState(emptyForm);
  const [editing, setEditing] = useState<Announcement | null>(null);
  const [baseline, setBaseline] = useState(emptyForm);
  const dirty = hasDraftChanges(form, baseline);
  useUnsavedChanges(dirty);
  const expirationError = dateRangeError(form.scheduledAt, form.expiresAt) ?? (form.expiresAt && Date.parse(form.expiresAt + '+08:00') <= Date.now() ? 'Expiration must be in the future.' : undefined);
  const scheduleError = !editing?.publishedAt && form.scheduledAt && Date.parse(form.scheduledAt + '+08:00') <= Date.now() ? 'Publication must be scheduled in the future.' : undefined;
  const [historyId, setHistoryId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const announcements = useQuery({
    queryKey: ['announcements', manage ? 'management' : 'inbox'],
    queryFn: () => getAnnouncements(manage),
    refetchInterval: 30_000,
  });
  const catalog = useQuery({ queryKey: ['academic-catalog'], queryFn: getAcademicCatalog, enabled: manage });
  const history = useQuery({
    queryKey: ['announcements', 'history', historyId],
    queryFn: () => getAnnouncementHistory(historyId!),
    enabled: manage && Boolean(historyId),
  });
  const refresh = () => Promise.all([
    queryClient.invalidateQueries({ queryKey: ['announcements'] }),
    queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  ]);
  const save = useMutation({
    mutationFn: () => {
      requireValid(scheduleError ?? expirationError);
      const data = {
        title: form.title.trim(), body: form.body.trim(), audience: form.audience,
        departmentId: form.departmentId || null, programId: form.programId || null,
        scheduledAt: editing?.publishedAt ? editing.scheduledAt : fromClinicInput(form.scheduledAt),
        expiresAt: fromClinicInput(form.expiresAt),
      };
      return editing ? updateAnnouncement(editing.id, data) : createAnnouncement(data);
    },
    onSuccess: async () => {
      setFeedback(editing ? 'Announcement updated.' : form.scheduledAt ? 'Announcement scheduled.' : 'Announcement draft saved.');
      setEditing(null);
      setForm(emptyForm);
      setBaseline(emptyForm);
      await refresh();
    },
  });
  const action = useMutation({
    mutationFn: async (request: { id: string; kind: 'publish' | 'archive' | 'read'; read?: boolean }) => {
      if (request.kind === 'publish') return publishAnnouncement(request.id);
      if (request.kind === 'archive') return archiveAnnouncement(request.id);
      return setAnnouncementRead(request.id, Boolean(request.read));
    },
    onSuccess: async (_, request) => {
      if (request.kind === 'publish') setFeedback('Announcement published and sent to the selected users.');
      if (request.kind === 'archive') {
        setFeedback('Announcement archived.');
        if (editing?.id === request.id) { setEditing(null); setForm(emptyForm); setBaseline(emptyForm); }
      }
      await refresh();
    },
  });

  function edit(item: Announcement) {
    if (!confirmDiscard(dirty)) return;
    setEditing(item);
    const next = {
      title: item.title, body: item.body, audience: item.audience,
      departmentId: item.departmentId ?? '', programId: item.programId ?? '',
      scheduledAt: clinicInput(item.scheduledAt), expiresAt: clinicInput(item.expiresAt),
    };
    setForm(next);
    setBaseline(next);
    save.reset();
  }

  const departments = catalog.data ?? [];
  const programs = departments.filter((item) => !form.departmentId || item.id === form.departmentId).flatMap((item) => item.programs);
  const targetingLocked = Boolean(editing?.publishedAt);
  return <Box sx={{ display: 'grid', gap: 3 }}>
    <PageHeader title="Announcements" eyebrow="Communication" action={canManage &&
      <Button variant="secondary" onClick={() => { action.reset(); setPublisherView(!publisherView); }}>
        {manage ? 'View inbox' : 'Manage announcements'}
      </Button>} />
    <MutationFeedback open={Boolean(feedback)} message={feedback} onClose={() => setFeedback('')} />
    {manage && <Card title={editing ? 'Edit announcement' : 'Create announcement'}>
      <Box component="form" sx={{ display: 'grid', gap: 2, p: 2.5 }} onSubmit={(event) => {
        event.preventDefault();
        if (!save.isPending && form.title.trim() && form.body.trim() && !expirationError && !scheduleError) save.mutate();
      }}>
        <FormField required label="Title" value={form.title} error={fieldError(save.error, 'title')} onChange={(event) => { save.reset(); setForm({ ...form, title: event.target.value }); }} />
        <FormField required multiline minRows={4} label="Message" value={form.body} error={fieldError(save.error, 'body')} onChange={(event) => { save.reset(); setForm({ ...form, body: event.target.value }); }} />
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { sm: 'repeat(3, minmax(0, 1fr))' } }}>
          <FormField select label="Audience" disabled={targetingLocked} value={form.audience} onChange={(event) => {
            const audience = event.target.value;
            setForm({ ...form, audience, programId: ['ALL', 'STUDENT'].includes(audience) ? form.programId : '' });
          }}>
            {audiences.map((item) => <MenuItem key={item} value={item}>{item.replaceAll('_', ' ')}</MenuItem>)}
          </FormField>
          <FormField select label="Department" disabled={targetingLocked || !catalog.isSuccess} value={form.departmentId}
            onChange={(event) => setForm({ ...form, departmentId: event.target.value, programId: '' })}>
            <MenuItem value="">Any department</MenuItem>
            {departments.map((item) => <MenuItem key={item.id} value={item.id}>{item.name}</MenuItem>)}
            {form.departmentId && !departments.some((item) => item.id === form.departmentId) && <MenuItem value={form.departmentId}>Unavailable department</MenuItem>}
          </FormField>
          <FormField select label="Program" disabled={targetingLocked || !catalog.isSuccess || !['ALL', 'STUDENT'].includes(form.audience)}
            value={form.programId} onChange={(event) => setForm({ ...form, programId: event.target.value })}>
            <MenuItem value="">Any program</MenuItem>
            {programs.map((item) => <MenuItem key={item.id} value={item.id}>{item.name}</MenuItem>)}
            {form.programId && !programs.some((item) => item.id === form.programId) && <MenuItem value={form.programId}>Unavailable program</MenuItem>}
          </FormField>
        </Box>
        {catalog.isError && <Alert severity="warning" action={<Button onClick={() => void catalog.refetch()}>Retry</Button>}>{errorMessage(catalog.error, 'Department and program options could not be loaded.')}</Alert>}
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { sm: '1fr 1fr' } }}>
          <Box sx={{ display: 'grid', gap: 0.5 }}>
            <Typography component="label" htmlFor="announcement-publish-at" variant="body2">Publish at (Philippine time)</Typography>
            <FormField id="announcement-publish-at" type="datetime-local" label="Publish at (Philippine time)" hideLabel
              disabled={targetingLocked} value={form.scheduledAt} error={scheduleError ?? fieldError(save.error, 'scheduledAt')} slotProps={{ htmlInput: { step: 1 } }}
              onChange={(event) => setForm({ ...form, scheduledAt: event.target.value })} />
          </Box>
          <Box sx={{ display: 'grid', gap: 0.5 }}>
            <Typography component="label" htmlFor="announcement-expires-at" variant="body2">Expires at (Philippine time)</Typography>
            <FormField id="announcement-expires-at" type="datetime-local" label="Expires at (Philippine time)" hideLabel
              value={form.expiresAt} error={expirationError ?? fieldError(save.error, 'expiresAt')} slotProps={{ htmlInput: { step: 1 } }}
              onChange={(event) => setForm({ ...form, expiresAt: event.target.value })} />
          </Box>
        </Box>
        {save.isError && <Alert severity="error">{errorMessage(save.error, 'Unable to save the announcement.')}</Alert>}
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
          <Button type="submit" loading={save.isPending} disabled={Boolean(expirationError || scheduleError)}>
            {editing ? 'Save changes' : form.scheduledAt ? 'Schedule publication' : 'Save draft'}
          </Button>
          {editing && <Button variant="secondary" onClick={() => { if (confirmDiscard(dirty)) { setEditing(null); setForm(emptyForm); setBaseline(emptyForm); save.reset(); } }}>Cancel edit</Button>}
        </Box>
      </Box>
    </Card>}
    <Card title={manage ? 'Announcement history' : 'Inbox'}>
      {action.isError && <Alert severity="error" sx={{ m: 2 }}>{errorMessage(action.error, 'Unable to update the announcement.')}</Alert>}
      {announcements.isLoading && <LoadingState label="Loading announcements..." />}
      {announcements.isError && <ErrorState error={announcements.error} message="Unable to load announcements." onRetry={() => void announcements.refetch()} />}
      {announcements.isSuccess && !announcements.data.length && <Typography sx={{ p: 2.5 }}>No announcements yet.</Typography>}
      {announcements.data?.map((item) => {
        const state = item.lifecycle ?? (item.publishedAt ? 'PUBLISHED' : 'DRAFT');
        const department = departments.find((entry) => entry.id === item.departmentId);
        const program = departments.flatMap((entry) => entry.programs).find((entry) => entry.id === item.programId);
        return <Box key={item.id} sx={{ p: 2.5, borderTop: 1, borderColor: 'divider' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
            <Typography component="h3" variant="subtitle1" sx={{ fontWeight: 700 }}>{item.title}</Typography>
            <StatusChip state={manage ? state : item.read ? 'READ' : 'UNREAD'} />
          </Box>
          <Typography variant="body2" sx={{ mt: 1, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{item.body}</Typography>
          <Box sx={{ mt: 1, display: 'flex', flexWrap: 'wrap', gap: 1.5 }}>
            {manage && <Typography variant="caption">Audience {item.audience.replaceAll('_', ' ')}
              {item.departmentId && ` · ${department?.name ?? 'Unavailable department'}`}
              {item.programId && ` · ${program?.name ?? 'Unavailable program'}`}</Typography>}
            {item.scheduledAt && manage && <Typography variant="caption">Scheduled {displayDate(item.scheduledAt)}</Typography>}
            {item.publishedAt && <Typography variant="caption">Published {displayDate(item.publishedAt)}</Typography>}
            {item.expiresAt && <Typography variant="caption">Expires {displayDate(item.expiresAt)}</Typography>}
          </Box>
          <Box sx={{ mt: 1.5, display: 'flex', flexWrap: 'wrap', gap: 1 }}>
            {manage ? <>
              {(state === 'DRAFT' || state === 'SCHEDULED') && <Button variant="secondary" disabled={action.isPending} onClick={() => action.mutate({ id: item.id, kind: 'publish' })}>{state === 'SCHEDULED' ? 'Publish now' : 'Publish'}</Button>}
              {state !== 'ARCHIVED' && <>
                <Button variant="secondary" onClick={() => edit(item)}>Edit</Button>
                <Button variant="secondary" disabled={action.isPending} onClick={() => action.mutate({ id: item.id, kind: 'archive' })}>Archive</Button>
              </>}
              <Button variant="secondary" aria-expanded={historyId === item.id} onClick={() => setHistoryId(historyId === item.id ? null : item.id)}>History</Button>
            </> : <Button variant="secondary" disabled={action.isPending} onClick={() => action.mutate({ id: item.id, kind: 'read', read: !item.read })}>Mark as {item.read ? 'unread' : 'read'}</Button>}
          </Box>
          {manage && historyId === item.id && <Box sx={{ mt: 2 }}>
            {history.isLoading && <LoadingState label="Loading history..." />}
            {history.isError && <ErrorState error={history.error} message="Unable to load history." onRetry={() => void history.refetch()} />}
            {history.isSuccess && !history.data.length && <Typography variant="body2">No activity recorded.</Typography>}
            {history.data?.map((entry) => <Typography key={entry.id} variant="body2">
              {eventLabels[entry.action] ?? entry.action} · {displayDate(entry.createdAt)}{entry.actor && ` · ${entry.actor.displayName}`}
            </Typography>)}
          </Box>}
        </Box>;
      })}
    </Card>
  </Box>;
}
