import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ClipboardPlus, Save, XCircle } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Divider from '@mui/material/Divider';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { permissionsForRoles } from '../auth/authorization';
import { Card } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { ErrorState, LoadingState, MutationFeedback } from '../components/ui/States';
import { StatusChip } from '../components/ui/StatusChip';
import { Modal } from '../components/ui/Modal';
import { useAuth } from '../hooks/useAuth';
import { createConsultation, getClinicVisit, getPatient, recordVitalSigns, updateVisitStatus } from '../services/api';

const blankVitals = { temperatureC: '', systolicBp: '', diastolicBp: '', pulseRate: '', respiratoryRate: '', oxygenSaturation: '', heightCm: '', weightKg: '' };
const blankPrescription = { medicineName: '', dosage: '', frequency: '', duration: '' };

function errorMessage(error: unknown, fallback: string) {
  const message = (error as { response?: { data?: { message?: string | string[] } } })?.response?.data?.message;
  return Array.isArray(message) ? message.join(', ') : message || fallback;
}

function newlineItems(value: string) {
  return value.split('\n').map((description) => description.trim()).filter(Boolean).map((description) => ({ description }));
}

export function ClinicVisitPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const auth = useAuth();
  const roles = auth.user?.roles ?? [];
  const canRecordVitals = roles.includes('CLINIC_NURSE');
  const canConsult = roles.some((role) => role === 'CLINIC_NURSE' || role === 'DOCTOR');
  const canChangeStatus = roles.some((role) => role === 'CLINIC_NURSE' || role === 'DOCTOR') && permissionsForRoles(roles).has('visits.manage');
  const [vitals, setVitals] = useState(blankVitals);
  const [consultation, setConsultation] = useState({ subjective: '', objective: '', assessment: '', plan: '', diagnoses: '', treatments: '', prescriptionInstructions: '' });
  const [prescription, setPrescription] = useState(blankPrescription);
  const [prescriptions, setPrescriptions] = useState<Array<typeof blankPrescription>>([]);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancellationReason, setCancellationReason] = useState('');
  const [validation, setValidation] = useState<string | null>(null);

  const visit = useQuery({ queryKey: ['clinic-visit', id], queryFn: () => getClinicVisit(id), enabled: Boolean(id) });
  const patient = useQuery({ queryKey: ['patient-summary', visit.data?.patientId], queryFn: () => getPatient(visit.data!.patientId), enabled: Boolean(visit.data?.patientId) });
  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ['clinic-visit', id] });
    await queryClient.invalidateQueries({ queryKey: ['active-visits'] });
  };

  const saveVitals = useMutation({
    mutationFn: () => {
      const values = Object.fromEntries(Object.entries(vitals).filter(([, value]) => value !== '').map(([key, value]) => [key, Number(value)]));
      if (!Object.keys(values).length) throw new Error('Record at least one vital-sign observation.');
      if (values.systolicBp !== undefined && values.diastolicBp !== undefined && values.systolicBp <= values.diastolicBp) throw new Error('Systolic BP must be higher than diastolic BP.');
      return recordVitalSigns(id, values);
    },
    onSuccess: async () => { setVitals(blankVitals); setValidation(null); await refresh(); },
  });
  const saveConsultation = useMutation({
    mutationFn: () => {
      if (!consultation.assessment.trim() || !consultation.plan.trim()) throw new Error('Assessment and follow-up instructions are required for a consultation note.');
      const items = [...prescriptions, prescription].filter((item) => item.medicineName.trim() || item.dosage.trim() || item.frequency.trim());
      if (items.some((item) => !item.medicineName.trim() || !item.dosage.trim() || !item.frequency.trim())) throw new Error('Each prescription needs a medicine, dosage, and frequency.');
      return createConsultation(id, {
        subjective: consultation.subjective || undefined,
        objective: consultation.objective || undefined,
        assessment: consultation.assessment,
        plan: consultation.plan,
        diagnoses: newlineItems(consultation.diagnoses),
        treatments: newlineItems(consultation.treatments),
        prescriptionInstructions: consultation.prescriptionInstructions || undefined,
        prescriptionItems: items.map((item) => ({ ...item, duration: item.duration || undefined })),
      });
    },
    onSuccess: async () => { setConsultation({ subjective: '', objective: '', assessment: '', plan: '', diagnoses: '', treatments: '', prescriptionInstructions: '' }); setPrescription(blankPrescription); setPrescriptions([]); setValidation(null); await refresh(); },
  });
  const complete = useMutation({ mutationFn: () => updateVisitStatus(id, 'COMPLETED'), onSuccess: refresh });
  const cancel = useMutation({ mutationFn: () => updateVisitStatus(id, 'CANCELLED', cancellationReason.trim()), onSuccess: async () => { setCancelOpen(false); setCancellationReason(''); await refresh(); } });

  if (visit.isLoading) return <LoadingState label="Loading clinic visit..." />;
  if (visit.isError || !visit.data) return <ErrorState message="Unable to load this clinic visit." onRetry={() => void visit.refetch()} retrying={visit.isFetching} />;

  const current = visit.data;
  const isTerminal = current.status === 'COMPLETED' || current.status === 'CANCELLED';
  const hasVitals = Boolean(current.vitalSigns?.length);
  const hasConsultation = Boolean(current.consultations?.length);
  const completeBlocked = current.status !== 'IN_CONSULTATION' || !hasVitals || !hasConsultation;
  const tryComplete = () => {
    if (completeBlocked) {
      const missing = [!hasVitals && 'vital signs', !hasConsultation && 'a consultation note'].filter(Boolean).join(' and ');
      setValidation(current.status !== 'IN_CONSULTATION' ? 'Record a consultation before completing this visit.' : `Before completing, record ${missing}.`);
      return;
    }
    complete.mutate();
  };

  return <Box sx={{ display: 'grid', gap: 3 }}>
    <MutationFeedback open={saveVitals.isSuccess} message="Vital signs recorded." onClose={() => saveVitals.reset()} />
    <MutationFeedback open={saveConsultation.isSuccess} message="Consultation recorded." onClose={() => saveConsultation.reset()} />
    <MutationFeedback open={complete.isSuccess} message="Visit completed." onClose={() => complete.reset()} />
    <Box sx={{ display: 'flex', alignItems: { xs: 'flex-start', sm: 'center' }, justifyContent: 'space-between', gap: 2, flexDirection: { xs: 'column', sm: 'row' } }}>
      <Box>
        <Button variant="secondary" onClick={() => navigate('/appointments')}><ArrowLeft size={16} /> Appointments</Button>
        <Typography component="h1" variant="h4" sx={{ mt: 1.5, fontWeight: 750 }}>Clinic visit</Typography>
        <Typography color="text.secondary" variant="body2">Document care for this visit. Clinical entries become part of the patient record.</Typography>
      </Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}><StatusChip state={current.status} /><Typography variant="caption" color="text.secondary">Started {new Date(current.visitDate).toLocaleString()}</Typography></Box>
    </Box>

    <Card title="Patient summary" description="Use this summary to confirm you are documenting the correct patient.">
      <Box sx={{ p: 2.5, display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1.3fr 1fr 1fr' }, gap: 2 }}>
        <Box><Typography variant="h6">{current.patient.firstName} {current.patient.lastName}</Typography><Typography variant="body2" color="text.secondary">{current.patient.patientNumber}</Typography><Typography sx={{ mt: 1.5 }} variant="body2"><b>Chief complaint:</b> {current.chiefComplaint || 'Not recorded'}</Typography></Box>
        <Box><Typography variant="subtitle2">Allergies</Typography><Typography variant="body2" color="text.secondary">{patient.data?.allergies?.filter((item) => item.isActive).map((item) => item.allergen).join(', ') || 'None recorded'}</Typography></Box>
        <Box><Typography variant="subtitle2">Active conditions</Typography><Typography variant="body2" color="text.secondary">{patient.data?.conditions?.filter((item) => item.isActive).map((item) => item.name).join(', ') || 'None recorded'}</Typography></Box>
      </Box>
    </Card>

    {validation && <Alert severity="warning" onClose={() => setValidation(null)}>{validation}</Alert>}
    {(saveVitals.isError || saveConsultation.isError || complete.isError || cancel.isError) && <Alert severity="error">{errorMessage(saveVitals.error || saveConsultation.error || complete.error || cancel.error, 'Unable to save the clinical record. Please review the required information and try again.')}</Alert>}
    {isTerminal && <Alert severity={current.status === 'CANCELLED' ? 'warning' : 'success'}>{current.status === 'CANCELLED' ? `This visit was cancelled${current.cancellationReason ? `: ${current.cancellationReason}` : '.'}` : 'This visit is complete and is now read-only.'}</Alert>}

    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, .85fr) minmax(0, 1.15fr)' }, gap: 3 }}>
      <Card title="Vital signs" description="At least one set is required before completing the visit.">
        <Box component="form" onSubmit={(event) => { event.preventDefault(); saveVitals.mutate(); }} sx={{ p: 2.5, display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 1.5 }}>
          {Object.entries({ temperatureC: 'Temperature °C', systolicBp: 'Systolic BP', diastolicBp: 'Diastolic BP', pulseRate: 'Pulse rate', respiratoryRate: 'Respiratory rate', oxygenSaturation: 'Oxygen saturation %', heightCm: 'Height cm', weightKg: 'Weight kg' }).map(([key, label]) => <TextField key={key} size="small" type="number" label={label} value={vitals[key as keyof typeof vitals]} disabled={!canRecordVitals || isTerminal} onChange={(event) => setVitals({ ...vitals, [key]: event.target.value })} slotProps={{ htmlInput: { step: key === 'temperatureC' || key === 'heightCm' || key === 'weightKg' ? '0.1' : '1' } }} />)}
          {canRecordVitals && !isTerminal && <Box sx={{ gridColumn: '1 / -1' }}><Button type="submit" loading={saveVitals.isPending}><Save size={16} /> Record vital signs</Button></Box>}
          {current.vitalSigns?.length ? <Box sx={{ gridColumn: '1 / -1' }}><Divider sx={{ my: 0.5 }} />{current.vitalSigns.map((entry, index) => <Typography key={entry.id} variant="caption" sx={{ display: 'block' }}>{index + 1}. {entry.temperatureC ? `${entry.temperatureC}°C · ` : ''}{entry.systolicBp ? `${entry.systolicBp}/${entry.diastolicBp ?? '?'} BP · ` : ''}{entry.pulseRate ? `${entry.pulseRate} bpm` : 'Recorded'}</Typography>)}</Box> : null}
        </Box>
      </Card>

      <Card title="Consultation" description="Assessment and follow-up instructions are required when saving a consultation.">
        <Box component="form" onSubmit={(event) => { event.preventDefault(); saveConsultation.mutate(); }} sx={{ p: 2.5, display: 'grid', gap: 1.5 }}>
          <TextField multiline minRows={2} label="Subjective notes" value={consultation.subjective} disabled={!canConsult || isTerminal} onChange={(event) => setConsultation({ ...consultation, subjective: event.target.value })} />
          <TextField multiline minRows={2} label="Objective findings" value={consultation.objective} disabled={!canConsult || isTerminal} onChange={(event) => setConsultation({ ...consultation, objective: event.target.value })} />
          <TextField required multiline minRows={2} label="Assessment / consultation notes" value={consultation.assessment} disabled={!canConsult || isTerminal} onChange={(event) => setConsultation({ ...consultation, assessment: event.target.value })} />
          <TextField multiline minRows={2} label="Diagnosis (one per line)" value={consultation.diagnoses} disabled={!canConsult || isTerminal} onChange={(event) => setConsultation({ ...consultation, diagnoses: event.target.value })} />
          <TextField multiline minRows={2} label="Treatment (one per line)" value={consultation.treatments} disabled={!canConsult || isTerminal} onChange={(event) => setConsultation({ ...consultation, treatments: event.target.value })} />
          <Typography variant="subtitle2" sx={{ mt: 0.5 }}>Prescription</Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1.3fr 1fr 1fr 1fr' }, gap: 1 }}>
            {Object.entries({ medicineName: 'Medicine', dosage: 'Dosage', frequency: 'Frequency', duration: 'Duration' }).map(([key, label]) => <TextField key={key} size="small" label={label} value={prescription[key as keyof typeof prescription]} disabled={!canConsult || isTerminal} onChange={(event) => setPrescription({ ...prescription, [key]: event.target.value })} />)}
          </Box>
          {canConsult && !isTerminal && <Box><Button type="button" variant="secondary" onClick={() => { if (!prescription.medicineName.trim() || !prescription.dosage.trim() || !prescription.frequency.trim()) { setValidation('Enter a medicine, dosage, and frequency before adding another prescription.'); return; } setPrescriptions([...prescriptions, prescription]); setPrescription(blankPrescription); }}>Add another prescription</Button></Box>}
          {prescriptions.map((item, index) => <Typography key={`${item.medicineName}-${index}`} variant="caption">{item.medicineName} · {item.dosage} · {item.frequency}{item.duration ? ` · ${item.duration}` : ''}</Typography>)}
          <TextField multiline minRows={2} label="Prescription instructions" value={consultation.prescriptionInstructions} disabled={!canConsult || isTerminal} onChange={(event) => setConsultation({ ...consultation, prescriptionInstructions: event.target.value })} />
          <TextField required multiline minRows={2} label="Follow-up instructions" value={consultation.plan} disabled={!canConsult || isTerminal} onChange={(event) => setConsultation({ ...consultation, plan: event.target.value })} />
          {canConsult && !isTerminal && <Box><Button type="submit" loading={saveConsultation.isPending}><ClipboardPlus size={16} /> Save consultation</Button></Box>}
          {current.consultations?.length ? <Box><Divider sx={{ my: 1 }} />{current.consultations.map((entry) => <Box key={entry.id} sx={{ py: 1 }}><Typography variant="subtitle2">{entry.assessment || 'Consultation note'}</Typography><Typography variant="body2" color="text.secondary">Follow-up: {entry.plan || 'Not recorded'}</Typography></Box>)}</Box> : null}
        </Box>
      </Card>
    </Box>

    {canChangeStatus && !isTerminal && <Card title="Close visit" description="Completion locks the record. Cancellation requires a reason and also locks the record."><Box sx={{ p: 2.5, display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}><Button onClick={tryComplete} loading={complete.isPending}>Complete visit</Button><Button variant="danger" onClick={() => setCancelOpen(true)}><XCircle size={16} /> Cancel visit</Button>{completeBlocked && <Typography variant="caption" color="text.secondary">Completion requires consultation status, vital signs, and a consultation note.</Typography>}</Box></Card>}

    <Modal open={cancelOpen} onClose={() => setCancelOpen(false)} title="Cancel clinic visit" description="This closes the visit and prevents further clinical entries." maxWidth="sm"><Box sx={{ display: 'grid', gap: 2 }}><TextField required autoFocus multiline minRows={3} label="Cancellation reason" value={cancellationReason} onChange={(event) => setCancellationReason(event.target.value)} error={cancel.isError || (!cancellationReason.trim() && validation === 'A cancellation reason is required.')} helperText="Required for the patient record and audit history." /><Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1 }}><Button variant="secondary" onClick={() => setCancelOpen(false)}>Keep visit open</Button><Button variant="danger" loading={cancel.isPending} onClick={() => { if (!cancellationReason.trim()) { setValidation('A cancellation reason is required.'); return; } cancel.mutate(); }}>Cancel visit</Button></Box></Box></Modal>
  </Box>;
}
