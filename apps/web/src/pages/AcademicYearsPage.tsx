import { requestErrorMessage as errorMessage } from '../services/request-errors';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, CalendarRange, Play, Plus } from 'lucide-react';
import { useState } from 'react';
import { Alert, Avatar, Box, MenuItem, Typography } from '@mui/material';
import { Badge } from '../components/ui/Badge';
import { StatusChip } from '../components/ui/StatusChip';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { ErrorState, LoadingState, MutationFeedback } from '../components/ui/States';
import { dateRangeError, fieldError } from '../services/form-validation';
import { useUnsavedChanges } from '../hooks/useUnsavedChanges';
import { FormField } from '../components/ui/FormField';
import { PageHeader } from '../components/ui/PageHeader';
import {
  activateAcademicYear,
  activateSemester,
  archiveAcademicYear,
  archiveSemester,
  createAcademicYear,
  createSemester,
  getAcademicYears,
} from '../services/api';

function periodStatus(isActive: boolean, archiveStatus: 'ACTIVE' | 'ARCHIVED') {
  return archiveStatus === 'ARCHIVED' ? 'ARCHIVED' : isActive ? 'ACTIVE' : 'INACTIVE';
}

export function AcademicYearsPage() {
  const queryClient = useQueryClient();
  const years = useQuery({ queryKey: ['academic-years'], queryFn: getAcademicYears });
  const [yearForm, setYearForm] = useState({ label: '', startsAt: '', endsAt: '' });
  const [semesterForm, setSemesterForm] = useState({
    academicYearId: '',
    term: 'FIRST',
    label: '',
    startsAt: '',
    endsAt: '',
  });
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['academic-years'] });
    void queryClient.invalidateQueries({ queryKey: ['active-academic-period'] });
  };
  const createYear = useMutation({
    mutationFn: () =>
      createAcademicYear({
        ...yearForm,
        startsAt: new Date(yearForm.startsAt).toISOString(),
        endsAt: new Date(yearForm.endsAt).toISOString(),
      }),
    onSuccess: () => {
      setYearForm({ label: '', startsAt: '', endsAt: '' });
      refresh();
    },
  });
  const createTerm = useMutation({
    mutationFn: () =>
      createSemester({
        ...semesterForm,
        startsAt: new Date(semesterForm.startsAt).toISOString(),
        endsAt: new Date(semesterForm.endsAt).toISOString(),
      }),
    onSuccess: () => {
      setSemesterForm({ academicYearId: '', term: 'FIRST', label: '', startsAt: '', endsAt: '' });
      refresh();
    },
  });
  const activateYear = useMutation({ mutationFn: activateAcademicYear, onSuccess: refresh });
  const activateTerm = useMutation({ mutationFn: activateSemester, onSuccess: refresh });
  const archiveYear = useMutation({ mutationFn: archiveAcademicYear, onSuccess: refresh });
  const archiveTerm = useMutation({ mutationFn: archiveSemester, onSuccess: refresh });
  const selectedYear = years.data?.find((year) => year.id === semesterForm.academicYearId);
  const yearError = dateRangeError(yearForm.startsAt, yearForm.endsAt);
  const termError = dateRangeError(semesterForm.startsAt, semesterForm.endsAt) ?? (selectedYear && ((semesterForm.startsAt && semesterForm.startsAt < selectedYear.startsAt.slice(0, 10)) || (semesterForm.endsAt && semesterForm.endsAt > selectedYear.endsAt.slice(0, 10))) ? 'Semester dates must fit within the selected academic year.' : undefined);
  useUnsavedChanges(Boolean(yearForm.label || yearForm.startsAt || yearForm.endsAt || semesterForm.academicYearId || semesterForm.label || semesterForm.startsAt || semesterForm.endsAt || semesterForm.term !== 'FIRST'));

  if (years.isLoading) return <LoadingState label="Loading academic years..." />;
  if (years.isError) return <ErrorState error={years.error} message="Unable to load academic years." onRetry={() => void years.refetch()} retrying={years.isFetching} />;

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      <MutationFeedback open={createYear.isSuccess} message="Academic year created." onClose={() => createYear.reset()} />
      <MutationFeedback open={createTerm.isSuccess} message="Semester created." onClose={() => createTerm.reset()} />
      <PageHeader
        eyebrow="Administration"
        title="Academic years"
        description="Manage school-year and semester boundaries for records and requirements."
        action={
          <Badge variant="neutral">
            <CalendarRange size={14} />
            {years.data?.length ?? 0} configured
          </Badge>
        }
      />
      <Card title="Add academic year" description="Academic-year changes are restricted to administrators.">
        <Box
          component="form"
          sx={{
            display: 'grid',
            gap: 1.5,
            p: 2.5,
            gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr 1fr auto' },
            alignItems: 'center',
          }}
          onSubmit={(event) => {
            event.preventDefault();
            if (!yearError && yearForm.label.trim() && !createYear.isPending) createYear.mutate();
          }}
        >
          <FormField required fullWidth size="small" label="Label" value={yearForm.label} onChange={(event) => setYearForm({ ...yearForm, label: event.target.value })} placeholder="2027-2028" />
          <FormField required fullWidth size="small" label="Starts" type="date" value={yearForm.startsAt} onChange={(event) => setYearForm({ ...yearForm, startsAt: event.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
          <FormField required fullWidth size="small" label="Ends" type="date" value={yearForm.endsAt} error={yearError ?? fieldError(createYear.error, 'endsAt')} onChange={(event) => setYearForm({ ...yearForm, endsAt: event.target.value })} />
          <Button type="submit" loading={createYear.isPending} disabled={!yearForm.label.trim() || !yearForm.startsAt || !yearForm.endsAt || Boolean(yearError)}>
            <Plus className="h-4 w-4" />
            Add year
          </Button>
          {createYear.isError && <Alert severity="error" sx={{ gridColumn: '1 / -1' }}>{errorMessage(createYear.error)}</Alert>}
        </Box>
      </Card>
      <Card title="Add semester" description="Semesters must fit within their academic year and cannot overlap another semester.">
        <Box
          component="form"
          sx={{
            display: 'grid',
            gap: 1.5,
            p: 2.5,
            gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr 1fr 1fr 1fr auto' },
            alignItems: 'center',
          }}
          onSubmit={(event) => {
            event.preventDefault();
            if (!termError && semesterForm.label.trim() && !createTerm.isPending) createTerm.mutate();
          }}
        >
          <FormField select required label="Academic year" value={semesterForm.academicYearId} onChange={(event) => setSemesterForm({ ...semesterForm, academicYearId: event.target.value })}>
            {years.data?.filter((year) => year.archiveStatus !== 'ARCHIVED').map((year) => <MenuItem key={year.id} value={year.id}>{year.label}</MenuItem>)}
          </FormField>
          <FormField select required label="Term" value={semesterForm.term} onChange={(event) => setSemesterForm({ ...semesterForm, term: event.target.value })}>
            <MenuItem value="FIRST">First</MenuItem>
            <MenuItem value="SECOND">Second</MenuItem>
            <MenuItem value="SUMMER">Summer</MenuItem>
          </FormField>
          <FormField required label="Label" value={semesterForm.label} onChange={(event) => setSemesterForm({ ...semesterForm, label: event.target.value })} placeholder="First Semester" />
          <FormField required label="Starts" type="date" value={semesterForm.startsAt} onChange={(event) => setSemesterForm({ ...semesterForm, startsAt: event.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
          <FormField required label="Ends" type="date" value={semesterForm.endsAt} error={termError ?? fieldError(createTerm.error, 'endsAt')} min={semesterForm.startsAt || selectedYear?.startsAt.slice(0, 10)} max={selectedYear?.endsAt.slice(0, 10)} onChange={(event) => setSemesterForm({ ...semesterForm, endsAt: event.target.value })} />
          <Button type="submit" loading={createTerm.isPending} disabled={!semesterForm.academicYearId || !semesterForm.label.trim() || !semesterForm.startsAt || !semesterForm.endsAt || Boolean(termError)}>
            <Plus className="h-4 w-4" />
            Add semester
          </Button>
          {createTerm.isError && <Alert severity="error" sx={{ gridColumn: '1 / -1' }}>{errorMessage(createTerm.error)}</Alert>}
          {selectedYear && <Typography variant="caption" color="text.secondary" sx={{ gridColumn: '1 / -1' }}>Selected year: {selectedYear.label} ({new Date(selectedYear.startsAt).toLocaleDateString()} – {new Date(selectedYear.endsAt).toLocaleDateString()})</Typography>}
        </Box>
      </Card>
      <Card title="Academic-period history" description="Activate the period used by default. Archived periods retain their linked requirements and clearance records.">
        {years.data?.length ? (
          <Box>
            {years.data.map((year) => {
              const yearArchived = year.archiveStatus === 'ARCHIVED';
              return (
                <Box key={year.id} sx={{ px: 2.5, py: 2, borderBottom: 1, borderColor: 'divider', '&:last-child': { borderBottom: 0 } }}>
                  <Box sx={{ display: 'flex', alignItems: { xs: 'flex-start', sm: 'center' }, justifyContent: 'space-between', gap: 1.5, flexDirection: { xs: 'column', sm: 'row' } }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                      <Avatar variant="rounded" sx={{ width: 36, height: 36, bgcolor: 'primary.50', color: 'primary.main' }}><CalendarRange size={18} /></Avatar>
                      <Box>
                        <Typography variant="body2" sx={{ fontWeight: 700 }}>{year.label}</Typography>
                        <Typography variant="caption" color="text.secondary">{new Date(year.startsAt).toLocaleDateString()} – {new Date(year.endsAt).toLocaleDateString()}</Typography>
                      </Box>
                    </Box>
                    <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
                      <StatusChip state={periodStatus(year.isActive, year.archiveStatus)} />
                      {!year.isActive && !yearArchived && <Button variant="secondary" disabled={activateYear.isPending} onClick={() => activateYear.mutate(year.id)}><Play className="h-4 w-4" />Activate year</Button>}
                      {!year.isActive && !yearArchived && <Button variant="secondary" disabled={archiveYear.isPending} onClick={() => archiveYear.mutate(year.id)}><Archive className="h-4 w-4" />Archive</Button>}
                    </Box>
                  </Box>
                  {(activateYear.isError || archiveYear.isError) && <Alert severity="error" sx={{ mt: 1 }}>{errorMessage(activateYear.error ?? archiveYear.error)}</Alert>}
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                    {year.semesters.length} semesters · {year._count.requirements} requirements · {year._count.clearances} clearances
                  </Typography>
                  {year.semesters.map((semester) => {
                    const semesterArchived = semester.archiveStatus === 'ARCHIVED';
                    return (
                      <Box key={semester.id} sx={{ display: 'flex', alignItems: { xs: 'flex-start', sm: 'center' }, justifyContent: 'space-between', gap: 1.5, flexDirection: { xs: 'column', sm: 'row' }, ml: { sm: 5 }, mt: 1.5, p: 1.5, bgcolor: 'background.default', borderRadius: 2 }}>
                        <Box>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>{semester.label}</Typography>
                          <Typography variant="caption" color="text.secondary">{new Date(semester.startsAt).toLocaleDateString()} – {new Date(semester.endsAt).toLocaleDateString()}</Typography>
                        </Box>
                        <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
                          <StatusChip state={periodStatus(semester.isActive, semester.archiveStatus)} />
                          {!semester.isActive && !semesterArchived && <Button variant="secondary" disabled={activateTerm.isPending || yearArchived} onClick={() => activateTerm.mutate(semester.id)}><Play className="h-4 w-4" />Activate semester</Button>}
                          {!semester.isActive && !semesterArchived && !yearArchived && <Button variant="secondary" disabled={archiveTerm.isPending} onClick={() => archiveTerm.mutate(semester.id)}><Archive className="h-4 w-4" />Archive</Button>}
                        </Box>
                      </Box>
                    );
                  })}
                  {(activateTerm.isError || archiveTerm.isError) && <Alert severity="error" sx={{ mt: 1 }}>{errorMessage(activateTerm.error ?? archiveTerm.error)}</Alert>}
                </Box>
              );
            })}
          </Box>
        ) : (
          <Typography sx={{ p: 2.5 }} variant="body2" color="text.secondary">No academic years configured.</Typography>
        )}
      </Card>
    </Box>
  );
}
