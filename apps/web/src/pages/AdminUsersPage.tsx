import { RequestError, requestErrorMessage } from '../services/request-errors';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Alert, Box, MenuItem, Pagination, Typography } from '@mui/material';
import { ShieldCheck, UserPlus, Users } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { StatusChip } from '../components/ui/StatusChip';
import { Card } from '../components/ui/card';
import { ErrorState, LoadingState } from '../components/ui/States';
import {
  createClinicianInvitation,
  getAdminUsers,
  createAdminUser,
  updateAdminUserStatus,
  changeAdminUserRole,
  resetAdminUserPassword,
  getAdminUserActivity,
  type AdminUser,
} from '../services/api';
import { PageHeader } from '../components/ui/PageHeader';
import { FormField } from '../components/ui/FormField';
import { Button } from '../components/ui/button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { useAuth } from '../hooks/useAuth';
import { Modal } from '../components/ui/Modal';
import { confirmDiscard, useUnsavedChanges } from '../hooks/useUnsavedChanges';
import { fieldError } from '../services/form-validation';

const staffRoles = ['ADMINISTRATOR', 'CLINIC_NURSE', 'CLINIC_STAFF'] as const;
const roles = [...staffRoles, 'DOCTOR', 'DENTIST', 'STUDENT', 'FACULTY_STAFF'];
const statuses = ['ACTIVE', 'INACTIVE', 'SUSPENDED'];
const roleLabel = (value: string) =>
  value
    .toLowerCase()
    .replaceAll('_', ' ')
    .replace(/^./, (letter) => letter.toUpperCase());

export function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const params = {
    page,
    limit: 15,
    search: search.trim() || undefined,
    role: role || undefined,
    status: status || undefined,
  };
  const users = useQuery({
    queryKey: ['admin-users', params],
    queryFn: () => getAdminUsers(params),
  });
  const [account, setAccount] = useState({
    displayName: '',
    email: '',
    password: '',
    role: 'CLINIC_NURSE' as (typeof staffRoles)[number],
  });
  const [selected, setSelected] = useState<AdminUser | null>(null);
  const [operation, setOperation] = useState<'role' | 'status' | 'password' | null>(null);
  const [value, setValue] = useState('');
  const [activityUser, setActivityUser] = useState<AdminUser | null>(null);
  const [activityPage, setActivityPage] = useState(1);
  const activity = useQuery({
    queryKey: ['admin-user-activity', activityUser?.id, activityPage],
    queryFn: () => getAdminUserActivity(activityUser!.id, activityPage),
    enabled: Boolean(activityUser),
  });
  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ['admin-users'] });
    await queryClient.invalidateQueries({ queryKey: ['admin-user-activity'] });
  };
  const newAccount = useMutation({
    mutationFn: () => createAdminUser(account),
    onSuccess: async () => {
      setAccount({ displayName: '', email: '', password: '', role: 'CLINIC_NURSE' });
      setPage(1);
      await refresh();
    },
  });
  const change = useMutation({
    mutationFn: async () => {
      if (!selected) return;
      if (operation === 'status') await updateAdminUserStatus(selected.id, value);
      if (operation === 'role') await changeAdminUserRole(selected.id, value);
      if (operation === 'password') {
        if (value.length < 8 || value.length > 128)
          throw new RequestError(
            'VALIDATION_FAILED',
            'Enter a password between 8 and 128 characters.',
          );
        await resetAdminUserPassword(selected.id, value);
      }
    },
    onSuccess: async () => {
      setSelected(null);
      setOperation(null);
      setValue('');
      await refresh();
    },
  });
  const open = (user: AdminUser, action: 'role' | 'status' | 'password') => {
    change.reset();
    setSelected(user);
    setOperation(action);
    setValue(
      action === 'status'
        ? user.status === 'ACTIVE'
          ? 'INACTIVE'
          : 'ACTIVE'
        : action === 'role'
          ? (user.roles[0]?.name ?? 'CLINIC_NURSE')
          : '',
    );
  };
  const [form, setForm] = useState({
    displayName: '',
    email: '',
    role: 'DOCTOR' as 'DOCTOR' | 'DENTIST',
  });
  useUnsavedChanges(Boolean(account.displayName || account.email || account.password || account.role !== 'CLINIC_NURSE' || form.displayName || form.email || form.role !== 'DOCTOR' || (operation === 'password' && value)));
  const create = useMutation({
    mutationFn: () => createClinicianInvitation(form),
    onSuccess: async () => {
      setForm({ displayName: '', email: '', role: 'DOCTOR' });
    },
  });
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      <PageHeader
        eyebrow="Administration"
        title="User administration"
        description="Review accounts, roles, and activation status."
        action={
          <Badge variant="success">
            <Users size={14} />
            {users.data?.meta.total ?? 0} accounts
          </Badge>
        }
      />
      <Card
        title="Create staff account"
        description="Create an administrator, clinic nurse, or clinic staff account with an initial password."
      >
        <Box
          component="form"
          onSubmit={(event) => {
            event.preventDefault();
            newAccount.mutate();
          }}
          sx={{
            p: 2.5,
            display: 'grid',
            gap: 2,
            gridTemplateColumns: {
              xs: '1fr',
              sm: 'repeat(2, minmax(0, 1fr))',
              lg: 'repeat(4, minmax(0, 1fr))',
            },
            alignItems: 'center',
          }}
        >
          <FormField
            required
            size="small"
            label="Full name"
            error={fieldError(newAccount.error, 'displayName')}
            value={account.displayName}
            onChange={(event) => setAccount({ ...account, displayName: event.target.value })}
          />
          <FormField
            required
            size="small"
            type="email"
            label="Email"
            error={fieldError(newAccount.error, 'email')}
            value={account.email}
            onChange={(event) => setAccount({ ...account, email: event.target.value })}
          />
          <FormField
            required
            size="small"
            type="password"
            label="Initial password"
            error={fieldError(newAccount.error, 'password')}
            value={account.password}
            onChange={(event) => setAccount({ ...account, password: event.target.value })}
            slotProps={{ htmlInput: { minLength: 8, maxLength: 128 } }}
          />
          <FormField
            select
            size="small"
            label="Role"
            value={account.role}
            onChange={(event) =>
              setAccount({ ...account, role: event.target.value as typeof account.role })
            }
            sx={{ minWidth: 170 }}
          >
            {staffRoles.map((item) => (
              <MenuItem key={item} value={item}>
                {roleLabel(item)}
              </MenuItem>
            ))}
          </FormField>
          <Button type="submit" loading={newAccount.isPending}>
            <UserPlus size={16} />
            Create account
          </Button>
        </Box>
        {newAccount.isError && (
          <Alert severity="error" sx={{ mx: 2.5, mb: 2.5 }}>
            {requestErrorMessage(newAccount.error, 'Unable to create account.')}
          </Alert>
        )}
        {newAccount.isSuccess && (
          <Alert severity="success" sx={{ mx: 2.5, mb: 2.5 }}>
            Account created.
          </Alert>
        )}
      </Card>
      <Card
        title="Invite permanent doctor or dentist"
        description="Send a signup invitation to a permanent clinician. They will choose their own password. Part-time or visiting clinicians should receive a separate ticket from Clinic → Clinician access."
      >
        <Box
          component="form"
          onSubmit={(event) => {
            event.preventDefault();
            create.mutate();
          }}
          sx={{
            p: 2.5,
            display: 'grid',
            gap: 2,
            gridTemplateColumns: {
              xs: '1fr',
              sm: 'repeat(2, minmax(0, 1fr))',
              lg: 'repeat(4, minmax(0, 1fr))',
            },
            alignItems: 'center',
          }}
        >
          <FormField
            required
            size="small"
            label="Full name"
            value={form.displayName}
            onChange={(event) => setForm({ ...form, displayName: event.target.value })}
          />
          <FormField
            required
            size="small"
            type="email"
            label="Email"
            value={form.email}
            onChange={(event) => setForm({ ...form, email: event.target.value })}
          />
          <FormField
            select
            size="small"
            label="Role"
            value={form.role}
            onChange={(event) => setForm({ ...form, role: event.target.value as typeof form.role })}
            sx={{ minWidth: 170 }}
          >
            <MenuItem value="DOCTOR">Doctor</MenuItem>
            <MenuItem value="DENTIST">Dentist</MenuItem>
          </FormField>
          <Button type="submit" loading={create.isPending}>
            <UserPlus size={16} />
            Send invitation
          </Button>
        </Box>
        {create.isError && (
          <Alert severity="error" sx={{ mx: 2.5, mb: 2.5 }}>
            {requestErrorMessage(
              create.error,
              'The account could not be created. Check the email, password, and role.',
            )}
          </Alert>
        )}
        {create.isSuccess && (
          <Alert severity="success" sx={{ mx: 2.5, mb: 2.5 }}>
            Invitation sent. The clinician can finish signup from their email.
          </Alert>
        )}
      </Card>
      <Card
        title="System users"
        description="Role assignment and account changes are restricted to administrators."
      >
        <Box
          sx={{
            p: 2.5,
            display: 'grid',
            gap: 2,
            gridTemplateColumns: { xs: '1fr', md: '2fr 1fr 1fr' },
          }}
        >
          <FormField
            size="small"
            label="Search name, email or patient number"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
            sx={{ flex: '1 1 240px' }}
          />
          <FormField
            select
            size="small"
            label="Role"
            value={role}
            onChange={(event) => {
              setRole(event.target.value);
              setPage(1);
            }}
            sx={{ minWidth: 180 }}
          >
            <MenuItem value="">All roles</MenuItem>
            {roles.map((item) => (
              <MenuItem key={item} value={item}>
                {roleLabel(item)}
              </MenuItem>
            ))}
          </FormField>
          <FormField
            select
            size="small"
            label="Status"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
            sx={{ minWidth: 160 }}
          >
            <MenuItem value="">All statuses</MenuItem>
            {statuses.map((item) => (
              <MenuItem key={item} value={item}>
                {roleLabel(item)}
              </MenuItem>
            ))}
          </FormField>
        </Box>
        {users.isLoading && <LoadingState label="Loading users..." />}
        {users.isError && (
          <ErrorState
            error={users.error}
            message="Unable to load user administration."
            onRetry={() => void users.refetch()}
            retrying={users.isFetching}
          />
        )}
        {users.data?.data.length === 0 && (
          <Typography sx={{ p: 2.5 }} color="text.secondary">
            No matching accounts.
          </Typography>
        )}
        {change.isSuccess && <Alert severity="success">Account updated.</Alert>}
        <Box>
          {(users.data?.data ?? []).map((user) => (
            <Box
              sx={{
                display: 'flex',
                flexDirection: { xs: 'column', sm: 'row' },
                alignItems: { sm: 'center' },
                justifyContent: 'space-between',
                gap: 1.5,
                px: 2.5,
                py: 2,
                borderBottom: 1,
                borderColor: 'divider',
                '&:last-child': { borderBottom: 0 },
              }}
              key={user.id}
            >
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="body2" sx={{ fontWeight: 700 }}>
                  {user.displayName}
                </Typography>
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{ display: 'block', overflowWrap: 'anywhere' }}
                >
                  {user.email}
                </Typography>
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{ display: 'block', overflowWrap: 'anywhere' }}
                >
                  Linked patient:{' '}
                  {user.patient
                    ? `${user.patient.firstName} ${user.patient.lastName} (${user.patient.patientNumber})`
                    : (user.patientId ?? 'None')}
                </Typography>
              </Box>
              <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
                <StatusChip state={user.status} />
                {user.roles.map((role) => (
                  <Typography
                    component="span"
                    variant="caption"
                    color="text.secondary"
                    sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}
                    key={role.name}
                  >
                    <ShieldCheck size={14} />
                    {role.name}
                  </Typography>
                ))}
                <Button
                  variant="secondary"
                  disabled={
                    user.id === currentUser?.id ||
                    user.isTemporary ||
                    Boolean(user.patientId) ||
                    !user.roles.every((entry) => staffRoles.some((item) => item === entry.name))
                  }
                  onClick={() => open(user, 'role')}
                >
                  Change role
                </Button>
                <Button
                  variant="secondary"
                  disabled={user.id === currentUser?.id}
                  onClick={() => open(user, 'status')}
                >
                  {user.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                </Button>
                <Button variant="secondary" onClick={() => open(user, 'password')}>
                  Reset password
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setActivityUser(user);
                    setActivityPage(1);
                  }}
                >
                  Activity
                </Button>
              </Box>
            </Box>
          ))}
        </Box>
        {(users.data?.meta.totalPages ?? 0) > 1 && (
          <Pagination
            sx={{ p: 2 }}
            count={users.data!.meta.totalPages}
            page={page}
            onChange={(_, next) => setPage(next)}
          />
        )}
      </Card>
      <ConfirmDialog
        open={Boolean(selected)}
        title={
          operation === 'password'
            ? 'Reset password'
            : operation === 'role'
              ? 'Change role'
              : 'Change account status'
        }
        description={selected?.email}
        confirmLabel="Save change"
        onClose={() => {
          if (!change.isPending && confirmDiscard(operation === 'password' && Boolean(value))) {
            setSelected(null);
            setValue('');
          }
        }}
        onConfirm={() => change.mutate()}
        isConfirmLoading={change.isPending}
      >
        <Box sx={{ p: 2.5 }}>
          {operation === 'password' ? (
            <FormField
              fullWidth
              type="password"
              label="New password (8–128 characters)"
              value={value}
              onChange={(event) => setValue(event.target.value)}
              error={
                value.length > 0 && (value.length < 8 || value.length > 128)
                  ? 'Enter 8–128 characters.'
                  : undefined
              }
              helperText="Share the new password securely with the account holder. Existing refresh sessions are revoked."
            />
          ) : (
            <FormField
              select
              fullWidth
              label={operation === 'role' ? 'New role' : 'New status'}
              value={value}
              onChange={(event) => setValue(event.target.value)}
            >
              {(operation === 'role' ? staffRoles : statuses).map((item) => (
                <MenuItem key={item} value={item}>
                  {roleLabel(item)}
                </MenuItem>
              ))}
            </FormField>
          )}
          {change.isError && (
            <Alert severity="error" sx={{ mt: 2 }}>
              {requestErrorMessage(change.error, 'Unable to update account.')}
            </Alert>
          )}
        </Box>
      </ConfirmDialog>
      <Modal
        open={Boolean(activityUser)}
        onClose={() => setActivityUser(null)}
        title="Account activity"
        description={activityUser?.email}
        maxWidth="md"
      >
        <Box sx={{ p: 2.5 }}>
          {activity.isLoading && <LoadingState label="Loading account activity..." />}
          {activity.isError && (
            <ErrorState
              error={activity.error}
              message="Unable to load account activity."
              onRetry={() => void activity.refetch()}
            />
          )}
          {activity.data?.data.length === 0 && (
            <Typography color="text.secondary">No recorded account activity.</Typography>
          )}
          {activity.data?.data.map((entry) => (
            <Box key={entry.id} sx={{ py: 1.5, borderBottom: 1, borderColor: 'divider' }}>
              <Typography sx={{ fontWeight: 600 }}>{roleLabel(entry.action)}</Typography>
              {entry.next && (
                <Typography variant="body2">
                  {entry.previous ? `${roleLabel(entry.previous)} → ` : ''}
                  {roleLabel(entry.next)}
                </Typography>
              )}
              <Typography variant="caption" color="text.secondary">
                {new Date(entry.createdAt).toLocaleString()} ·{' '}
                {entry.actor?.displayName ?? 'System'}
              </Typography>
            </Box>
          ))}
          {(activity.data?.totalPages ?? 0) > 1 && (
            <Pagination
              count={activity.data!.totalPages}
              page={activityPage}
              onChange={(_, next) => setActivityPage(next)}
            />
          )}
        </Box>
      </Modal>
    </Box>
  );
}
