import { requestErrorMessage as errorMessage } from '../services/request-errors';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ClipboardCheck, FileCheck2, Pencil, Upload, X } from 'lucide-react';
import {
  Alert,
  Avatar,
  Box,
  Checkbox,
  FormControlLabel,
  MenuItem,
  Typography,
} from '@mui/material';
import { Badge } from '../components/ui/Badge';
import { StatusChip } from '../components/ui/StatusChip';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { EmptyState, ErrorState, LoadingState, MutationFeedback } from '../components/ui/States';
import { FormField } from '../components/ui/FormField';
import { PageHeader } from '../components/ui/PageHeader';
import { EvidencePreview } from '../components/EvidencePreview';
import { useAuth } from '../hooks/useAuth';
import { confirmDiscard, hasDraftChanges, useUnsavedChanges } from '../hooks/useUnsavedChanges';
import { fieldError, requireValid } from '../services/form-validation';
import {
  createRequirement,
  getAcademicCatalog,
  getAcademicYears,
  getRequirementSubmissionHistory,
  getRequirements,
  getRequirementSubmissions,
  reviewRequirementSubmission,
  submitRequirementEvidence,
  updateRequirement,
} from '../services/api';

const blankDraft = {
  name: '',
  description: '',
  applicableTo: 'STUDENT',
  academicYearId: '',
  semesterId: '',
  deadline: '',
  departmentIds: [] as string[],
  programIds: [] as string[],
  yearLevels: [] as number[],
};

export function RequirementsPage({
  embedded = false,
  view = 'catalogue',
}: { embedded?: boolean; view?: 'catalogue' | 'submissions' } = {}) {
  const auth = useAuth();
  const queryClient = useQueryClient();
  const isPatient = Boolean(
    auth.user?.roles.some((role) => role === 'STUDENT' || role === 'FACULTY_STAFF'),
  );
  const canReview = Boolean(
    auth.user?.roles.some((role) => ['CLINIC_NURSE', 'DOCTOR'].includes(role)),
  );
  const canManage = Boolean(auth.user?.roles.some((role) => ['CLINIC_NURSE'].includes(role)));
  const [requirementId, setRequirementId] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [expiresAt, setExpiresAt] = useState('');
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [historyId, setHistoryId] = useState<string | null>(null);
  const [draft, setDraft] = useState(blankDraft);
  const [baseline, setBaseline] = useState(blankDraft);
  const draftDirty = hasDraftChanges(draft, baseline);
  useUnsavedChanges(
    !embedded &&
      (draftDirty ||
        Boolean(requirementId || file || expiresAt) ||
        Object.values(reviewNotes).some((note) => note.trim())),
  );
  const requirements = useQuery({ queryKey: ['requirements'], queryFn: getRequirements });
  const submissions = useQuery({
    queryKey: ['requirement-submissions'],
    queryFn: getRequirementSubmissions,
    enabled: view === 'submissions',
  });
  const history = useQuery({
    queryKey: ['requirement-submission-history', historyId],
    queryFn: () => getRequirementSubmissionHistory(historyId!),
    enabled: Boolean(historyId),
  });
  const academicYears = useQuery({
    queryKey: ['academic-years'],
    queryFn: getAcademicYears,
    enabled: canManage,
  });
  const catalog = useQuery({
    queryKey: ['academic-catalog'],
    queryFn: getAcademicCatalog,
    enabled: canManage,
  });
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['requirement-submissions'] });
    void queryClient.invalidateQueries({ queryKey: ['requirements'] });
    void queryClient.invalidateQueries({ queryKey: ['clearance-eligibility'] });
  };
  const selectedYear = academicYears.data?.find((year) => year.id === draft.academicYearId);
  const period =
    selectedYear?.semesters.find((semester) => semester.id === draft.semesterId) ?? selectedYear;
  const minDeadline = period?.startsAt.slice(0, 10);
  const maxDeadline = period?.endsAt.slice(0, 10);
  const deadlineError =
    draft.deadline &&
    minDeadline &&
    maxDeadline &&
    (draft.deadline < minDeadline || draft.deadline > maxDeadline)
      ? 'Deadline must fall within the selected academic period.'
      : undefined;
  const fileError =
    file &&
    (!['application/pdf', 'image/png', 'image/jpeg'].includes(file.type) ||
      file.size === 0 ||
      file.size > 5 * 1024 * 1024)
      ? 'Choose a non-empty PDF, PNG or JPEG up to 5 MB.'
      : undefined;
  const upload = useMutation({
    mutationFn: () => submitRequirementEvidence(requirementId, file!, expiresAt),
    onSuccess: () => {
      setRequirementId('');
      setFile(null);
      setExpiresAt('');
      refresh();
    },
  });
  const review = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'VERIFIED' | 'REJECTED' }) =>
      reviewRequirementSubmission(id, status, reviewNotes[id]),
    onSuccess: (_, { id }) => {
      setReviewNotes((current) => ({ ...current, [id]: '' }));
      refresh();
    },
  });
  const save = useMutation({
    mutationFn: () => {
      requireValid(deadlineError);
      const payload = {
        ...draft,
        name: draft.name.trim(),
        description: draft.description.trim(),
        semesterId: editingId ? draft.semesterId || null : draft.semesterId || undefined,
        deadline: editingId ? draft.deadline || null : draft.deadline || undefined,
        departmentIds: draft.applicableTo === 'STUDENT' ? draft.departmentIds : [],
        programIds: draft.applicableTo === 'STUDENT' ? draft.programIds : [],
        yearLevels: draft.applicableTo === 'STUDENT' ? draft.yearLevels : [],
      };
      return editingId
        ? updateRequirement(editingId, payload)
        : createRequirement({
            ...payload,
            semesterId: draft.semesterId || undefined,
            deadline: draft.deadline || undefined,
          });
    },
    onSuccess: () => {
      setEditingId(null);
      setDraft(blankDraft);
      setBaseline(blankDraft);
      refresh();
    },
  });
  const availablePrograms =
    catalog.data
      ?.filter(
        (department) => !draft.departmentIds.length || draft.departmentIds.includes(department.id),
      )
      .flatMap((department) => department.programs) ?? [];
  const submissionByRequirement = new Map(
    (submissions.data ?? []).map((submission) => [
      submission.requirement.id ?? submission.requirement.name,
      submission.status,
    ]),
  );
  const toggle = <T,>(values: T[], value: T) =>
    values.includes(value) ? values.filter((item) => item !== value) : [...values, value];

  if (requirements.isLoading || (view === 'submissions' && submissions.isLoading))
    return <LoadingState label="Loading health requirements..." />;
  if (requirements.isError || (view === 'submissions' && submissions.isError))
    return (
      <ErrorState
        error={requirements.error ?? submissions.error}
        message="Unable to load health requirements."
        onRetry={() => {
          void requirements.refetch();
          void submissions.refetch();
        }}
        retrying={requirements.isFetching || submissions.isFetching}
      />
    );

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      <MutationFeedback
        open={upload.isSuccess}
        message="Evidence submitted for review."
        onClose={() => upload.reset()}
      />
      <MutationFeedback
        open={review.isSuccess}
        message="Requirement review recorded."
        onClose={() => review.reset()}
      />
      <MutationFeedback
        open={save.isSuccess}
        message={editingId ? 'Requirement updated.' : 'Requirement saved.'}
        onClose={() => save.reset()}
      />
      <Box id={embedded ? 'requirements' : undefined}>
        <PageHeader
          eyebrow={embedded ? undefined : 'Health records'}
          title={
            embedded
              ? '1. Verify requirements'
              : view === 'catalogue'
                ? 'Requirements catalogue'
                : 'Requirement submissions'
          }
          description={
            view === 'catalogue'
              ? 'Define who must submit each health requirement and when.'
              : isPatient
                ? 'Submit private evidence, resubmit rejected files, and follow every review decision.'
                : 'Review submitted evidence and its complete submission history.'
          }
          action={
            view === 'submissions' ? (
              <Badge variant="warning">
                <ClipboardCheck className="mr-1 inline h-3 w-3" />
                {submissions.data?.filter((item) => item.status === 'SUBMITTED').length ?? 0}{' '}
                awaiting review
              </Badge>
            ) : undefined
          }
        />
      </Box>
      {canManage && !embedded && view === 'catalogue' && (
        <Card
          title={editingId ? 'Edit requirement' : 'Create requirement'}
          description="Target everyone, an affiliation, or selected student departments, programs, and year levels."
        >
          <Box
            component="form"
            onSubmit={(event) => {
              event.preventDefault();
              if (!save.isPending && !deadlineError && draft.name.trim() && draft.academicYearId)
                save.mutate();
            }}
            sx={{ display: 'grid', gap: 2, p: 2.5, gridTemplateColumns: { md: 'repeat(2, 1fr)' } }}
          >
            <FormField
              label="Requirement name"
              required
              value={draft.name}
              error={fieldError(save.error, 'name')}
              onChange={(event) => {
                save.reset();
                setDraft({ ...draft, name: event.target.value });
              }}
            />
            <FormField
              select
              label="Applies to"
              value={draft.applicableTo}
              onChange={(event) => setDraft({ ...draft, applicableTo: event.target.value })}
            >
              <MenuItem value="ALL">Everyone</MenuItem>
              <MenuItem value="STUDENT">Students</MenuItem>
              <MenuItem value="FACULTY">Faculty</MenuItem>
              <MenuItem value="STAFF">Staff</MenuItem>
            </FormField>
            <FormField
              select
              label="Academic year"
              required
              value={draft.academicYearId}
              onChange={(event) =>
                setDraft({ ...draft, academicYearId: event.target.value, semesterId: '' })
              }
            >
              {academicYears.data?.map((year) => (
                <MenuItem key={year.id} value={year.id}>
                  {year.label}
                </MenuItem>
              ))}
            </FormField>
            <FormField
              select
              label="Semester (optional)"
              value={draft.semesterId}
              onChange={(event) => setDraft({ ...draft, semesterId: event.target.value })}
            >
              <MenuItem value="">Whole academic year</MenuItem>
              {selectedYear?.semesters.map((semester) => (
                <MenuItem key={semester.id} value={semester.id}>
                  {semester.label}
                </MenuItem>
              ))}
            </FormField>
            <FormField
              label="Description (optional)"
              value={draft.description}
              onChange={(event) => setDraft({ ...draft, description: event.target.value })}
            />
            <FormField
              label="Deadline (optional)"
              type="date"
              value={draft.deadline}
              min={minDeadline}
              max={maxDeadline}
              error={deadlineError ?? fieldError(save.error, 'deadline')}
              onChange={(event) => setDraft({ ...draft, deadline: event.target.value })}
            />
            {academicYears.isError && (
              <ErrorState
                error={academicYears.error}
                message="Unable to load academic years."
                onRetry={() => void academicYears.refetch()}
              />
            )}
            {catalog.isError && (
              <ErrorState
                error={catalog.error}
                message="Unable to load department and program options."
                onRetry={() => void catalog.refetch()}
              />
            )}
            {draft.applicableTo === 'STUDENT' && (
              <Box sx={{ gridColumn: '1 / -1', display: 'grid', gap: 1.5 }}>
                <Typography variant="subtitle2">Optional student targeting</Typography>
                <Box>
                  <Typography variant="caption" color="text.secondary">
                    Departments
                  </Typography>
                  <Box>
                    {catalog.data?.map((department) => (
                      <FormControlLabel
                        key={department.id}
                        control={
                          <Checkbox
                            checked={draft.departmentIds.includes(department.id)}
                            onChange={() =>
                              setDraft({
                                ...draft,
                                departmentIds: toggle(draft.departmentIds, department.id),
                                programIds: [],
                              })
                            }
                          />
                        }
                        label={department.name}
                      />
                    ))}
                  </Box>
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary">
                    Programs
                  </Typography>
                  <Box>
                    {availablePrograms.map((program) => (
                      <FormControlLabel
                        key={program.id}
                        control={
                          <Checkbox
                            checked={draft.programIds.includes(program.id)}
                            onChange={() =>
                              setDraft({
                                ...draft,
                                programIds: toggle(draft.programIds, program.id),
                              })
                            }
                          />
                        }
                        label={program.name}
                      />
                    ))}
                  </Box>
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary">
                    Year levels
                  </Typography>
                  <Box>
                    {[1, 2, 3, 4, 5, 6].map((year) => (
                      <FormControlLabel
                        key={year}
                        control={
                          <Checkbox
                            checked={draft.yearLevels.includes(year)}
                            onChange={() =>
                              setDraft({ ...draft, yearLevels: toggle(draft.yearLevels, year) })
                            }
                          />
                        }
                        label={`Year ${year}`}
                      />
                    ))}
                  </Box>
                </Box>
              </Box>
            )}
            <Box sx={{ gridColumn: '1 / -1', display: 'flex', gap: 1 }}>
              <Button
                type="submit"
                loading={save.isPending}
                disabled={!draft.name.trim() || !draft.academicYearId || Boolean(deadlineError)}
              >
                {editingId ? 'Save changes' : 'Create requirement'}
              </Button>
              {editingId && (
                <Button
                  variant="secondary"
                  onClick={() => {
                    if (confirmDiscard(draftDirty)) {
                      setEditingId(null);
                      setDraft(blankDraft);
                      setBaseline(blankDraft);
                      save.reset();
                    }
                  }}
                >
                  Cancel edit
                </Button>
              )}
            </Box>
            {save.isError && (
              <Alert severity="error" sx={{ gridColumn: '1 / -1' }}>
                {errorMessage(save.error)}
              </Alert>
            )}
          </Box>
        </Card>
      )}
      {isPatient && view === 'submissions' && (
        <Card
          title="Submit evidence"
          description="PDF, PNG, or JPEG; maximum file size 5 MB. Select a rejected requirement to resubmit replacement evidence."
        >
          <Box
            component="form"
            onSubmit={(event) => {
              event.preventDefault();
              if (file && requirementId && !fileError && !upload.isPending) upload.mutate();
            }}
            sx={{ display: 'grid', gap: 2, p: 2.5, gridTemplateColumns: { md: '2fr 1fr' } }}
          >
            <FormField
              select
              label="Requirement"
              value={requirementId}
              onChange={(event) => setRequirementId(event.target.value)}
              required
            >
              {requirements.data
                ?.filter((requirement) => {
                  const status = submissionByRequirement.get(requirement.id);
                  return !status || status === 'REJECTED';
                })
                .map((requirement) => (
                  <MenuItem key={requirement.id} value={requirement.id}>
                    {requirement.name}
                    {submissionByRequirement.get(requirement.id) === 'REJECTED'
                      ? ' (resubmit)'
                      : ''}
                  </MenuItem>
                ))}
            </FormField>
            <FormField
              label="Evidence expiry (optional)"
              type="date"
              value={expiresAt}
              onChange={(event) => setExpiresAt(event.target.value)}
              slotProps={{ inputLabel: { shrink: true } }}
            />
            <Button
              type="button"
              variant="secondary"
              onClick={() => document.getElementById('evidence-file')?.click()}
            >
              <Upload className="h-4 w-4" /> {file?.name ?? 'Choose evidence file'}
            </Button>
            <input
              id="evidence-file"
              hidden
              type="file"
              accept="application/pdf,image/png,image/jpeg"
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            />
            <Button
              type="submit"
              loading={upload.isPending}
              disabled={!file || !requirementId || Boolean(fileError)}
            >
              Submit evidence
            </Button>
            {fileError && (
              <Alert severity="error" sx={{ gridColumn: '1 / -1' }}>
                {fileError}
              </Alert>
            )}
            {upload.isError && (
              <Alert severity="error" sx={{ gridColumn: '1 / -1' }}>
                {errorMessage(upload.error)}
              </Alert>
            )}
          </Box>
        </Card>
      )}
      {view === 'catalogue' && (
        <Box
          sx={{
            display: 'grid',
            gap: 2,
            gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)', xl: 'repeat(3, 1fr)' },
          }}
        >
          {requirements.data?.map((requirement) => (
            <Card
              key={requirement.id}
              title={requirement.name}
              description={requirement.description || 'Health requirement'}
            >
              <Box sx={{ display: 'grid', gap: 0.5, px: 2.5, pb: 2.5 }}>
                <Typography variant="caption" color="text.secondary">
                  Applies to: {requirement.applicableTo}
                  {requirement.programIds?.length
                    ? ` · ${requirement.programIds.length} program(s)`
                    : ''}
                  {requirement.yearLevels?.length
                    ? ` · Years ${requirement.yearLevels.join(', ')}`
                    : ''}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Deadline:{' '}
                  {requirement.deadline
                    ? new Date(requirement.deadline).toLocaleDateString()
                    : 'None'}{' '}
                  · {requirement._count?.submissions ?? 0} submissions
                </Typography>
                {canManage && (
                  <Box sx={{ mt: 0.5 }}>
                    <Button
                      variant="secondary"
                      onClick={() => {
                        if (!confirmDiscard(draftDirty)) return;
                        setEditingId(requirement.id);
                        const next = {
                          name: requirement.name,
                          description: requirement.description || '',
                          applicableTo: requirement.applicableTo,
                          academicYearId: requirement.academicYearId || '',
                          semesterId: requirement.semesterId || '',
                          deadline: requirement.deadline ? requirement.deadline.slice(0, 10) : '',
                          departmentIds: requirement.departmentIds || [],
                          programIds: requirement.programIds || [],
                          yearLevels: requirement.yearLevels || [],
                        };
                        setDraft(next);
                        setBaseline(next);
                        save.reset();
                      }}
                    >
                      <Pencil className="h-4 w-4" /> Edit
                    </Button>
                  </Box>
                )}
              </Box>
            </Card>
          ))}
        </Box>
      )}
      {view === 'submissions' && (
        <Card
          title="Submission tracking"
          description={
            isPatient
              ? 'Your evidence, rejection reasons, and resubmission history.'
              : 'Open evidence securely before recording a decision.'
          }
        >
          {submissions.data?.length ? (
            submissions.data.map((submission) => (
              <Box
                key={submission.id}
                sx={{
                  display: 'flex',
                  flexDirection: { xs: 'column', md: 'row' },
                  alignItems: { md: 'center' },
                  justifyContent: 'space-between',
                  gap: 2,
                  p: 2.5,
                  borderBottom: 1,
                  borderColor: 'divider',
                  '&:last-child': { borderBottom: 0 },
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.5 }}>
                  <Avatar
                    variant="rounded"
                    sx={{ width: 36, height: 36, bgcolor: 'primary.50', color: 'primary.main' }}
                  >
                    <FileCheck2 size={18} />
                  </Avatar>
                  <Box>
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>
                      {submission.patient.firstName} {submission.patient.lastName}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {submission.requirement.name} ·{' '}
                      {new Date(submission.submittedAt).toLocaleDateString()}
                    </Typography>
                    {submission.notes && (
                      <Typography variant="body2" sx={{ mt: 0.5 }}>
                        Reviewer note: {submission.notes}
                      </Typography>
                    )}
                  </Box>
                </Box>
                <Box
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 1,
                    minWidth: { md: 420 },
                    justifyContent: { md: 'flex-end' },
                  }}
                >
                  <StatusChip state={submission.status} />
                  {submission.document && (
                    <EvidencePreview
                      submissionId={submission.id}
                      filename={submission.document.filename}
                      mimeType={submission.document.mimeType}
                    />
                  )}
                  <Button
                    variant="secondary"
                    onClick={() => setHistoryId(historyId === submission.id ? null : submission.id)}
                  >
                    History
                  </Button>
                  {canReview && submission.status === 'SUBMITTED' && (
                    <>
                      <FormField
                        size="small"
                        label="Review / rejection reason"
                        required
                        value={reviewNotes[submission.id] ?? ''}
                        onChange={(event) =>
                          setReviewNotes((current) => ({
                            ...current,
                            [submission.id]: event.target.value,
                          }))
                        }
                      />
                      <Button
                        variant="secondary"
                        disabled={review.isPending || !reviewNotes[submission.id]?.trim()}
                        onClick={() => review.mutate({ id: submission.id, status: 'VERIFIED' })}
                      >
                        <Check className="h-4 w-4" /> Verify
                      </Button>
                      <Button
                        variant="danger"
                        disabled={review.isPending || !reviewNotes[submission.id]?.trim()}
                        onClick={() => review.mutate({ id: submission.id, status: 'REJECTED' })}
                      >
                        <X className="h-4 w-4" /> Reject
                      </Button>
                    </>
                  )}
                </Box>
              </Box>
            ))
          ) : (
            <EmptyState
              title="No requirement submissions"
              description={
                isPatient
                  ? 'Choose a requirement and upload evidence to begin.'
                  : 'No evidence is awaiting review.'
              }
            />
          )}
          {historyId && (
            <Box sx={{ mx: 2.5, mb: 2 }}>
              <Typography variant="subtitle2">Submission history</Typography>
              {history.isLoading ? (
                <Typography variant="body2">Loading history…</Typography>
              ) : history.isError ? (
                <ErrorState error={history.error} message="Unable to load submission history." onRetry={() => void history.refetch()} />
              ) : (
                history.data?.map((entry, index) => (
                  <Typography
                    key={`${entry.timestamp}-${index}`}
                    variant="caption"
                    sx={{ display: 'block' }}
                  >
                    {new Date(entry.timestamp).toLocaleString()} · {entry.from || 'New'} →{' '}
                    {entry.to}
                    {entry.notes ? ` · ${entry.notes}` : ''}
                  </Typography>
                ))
              )}
            </Box>
          )}
          {review.isError && (
            <Alert severity="error" sx={{ m: 2.5 }}>
              {errorMessage(review.error)}
            </Alert>
          )}
        </Card>
      )}
    </Box>
  );
}
