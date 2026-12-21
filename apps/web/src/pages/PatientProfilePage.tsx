import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ClipboardPlus, FileText, Lock, Pencil, Save, ShieldAlert, Trash2, User, Clock, Eye, Stethoscope, Syringe, HeartPulse, ChevronDown, Upload, Download } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Button,
  Chip,
  Divider,
  Grid,
  MenuItem,
  Paper,
  Tab,
  Tabs,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
} from '@mui/material';
import { Badge } from '../components/ui/Badge';
import { StatusChip } from '../components/ui/StatusChip';
import { Card } from '../components/ui/card';
import { ErrorState, LoadingState } from '../components/ui/States';
import { FormField } from '../components/ui/FormField';
import { Modal } from '../components/ui/Modal';
import {
  getPatient,
  getPatientDocuments,
  getAuditLogs,
  downloadPrivateDocument,
  previewPrivateDocument,
  uploadPatientDocument,
  deletePrivateDocument,
  updatePatient,
  updatePatientHealthRecord,
  updateMyPatientHealthRecord,
  type Patient,
  type PatientHealthRecord,
  type PatientHealthRecordInput,
  type DatedClinicalEntry,
  type HealthRecordChecklist,
} from '../services/api';
import { useAuth } from '../hooks/useAuth';

const medicalConditions = [
  'Allergy', 'Asthma', 'Anemia', 'Fainting', 'Behavioral problem', 'Hearing problem',
  'Pneumonia', 'Scoliosis', 'Fractures', 'Hospitalization', 'Operation', 'Chicken pox',
  'Dysmenorrhea', 'Epilepsy', 'Measles', 'Primary complex', 'Ear discharge', 'Mumps',
  'Diabetes', 'Tonsillitis', 'Hypertension', 'Insomnia', 'Heart disease', 'Kidney disease',
  'Dengue fever', 'Typhoid fever', 'Migraine', 'Bleeding problem', 'Speech problem',
  'Eating disorder', 'Jaundice', 'Visual problem', 'Others',
];
const familyConditions = [
  'Cancer', 'Heart problem', 'High blood pressure', 'Diabetes', 'Kidney problem',
  'Seizure disorder', 'Autoimmune disorder', 'Tuberculosis', 'Asthma', 'Bleeding tendencies',
  'Mental disorders', 'Stroke', 'Hyperlipidemia', 'Alcoholism',
];
const psychosocialItems = [
  'Drinking', 'Smoking', 'Drug use', 'Driving', 'Physical abuse', 'Sexual abuse', 'Verbal abuse',
];
const examItems = [
  'Skin', 'Head', 'Eyes / visual acuity', 'Ears / hearing', 'Nose', 'Throat',
  'Mouth / tongue', 'Teeth / gums', 'Neck', 'Chest / lungs', 'Breasts', 'Heart',
  'Abdomen', 'Testicular exam', 'Rectal exam', 'Extremities',
];
const labItems = [
  'CBC', 'Urinalysis', 'Fecalysis', 'Chest X-ray', 'Hepatitis B antigen', 'Hepatitis B antibody',
  'Occult blood', 'PSA', 'Mammogram', 'Pap test', 'Fasting blood sugar', 'Creatinine',
  'Uric acid', 'Cholesterol', 'ECG',
];

type UserRole = 'PATIENT' | 'NURSE' | 'DOCTOR' | 'ADMIN' | 'CLINIC_STAFF' | 'DENTIST';
type FieldPermission = 'patient' | 'nurse' | 'doctor' | 'clinicStaff' | 'readonly';

interface FieldConfig {
  permission: FieldPermission;
  label: string;
  description?: string;
}

const fieldPermissions: Record<string, FieldConfig> = {
  firstName: { permission: 'clinicStaff', label: 'First Name' },
  middleName: { permission: 'clinicStaff', label: 'Middle Name' },
  lastName: { permission: 'clinicStaff', label: 'Last Name' },
  email: { permission: 'clinicStaff', label: 'Email' },
  phone: { permission: 'clinicStaff', label: 'Mobile Number' },
  landline: { permission: 'clinicStaff', label: 'Landline' },
  address: { permission: 'clinicStaff', label: 'Address' },
  sex: { permission: 'clinicStaff', label: 'Sex' },
  birthDate: { permission: 'readonly', label: 'Date of Birth' },
  institutionalId: { permission: 'clinicStaff', label: 'Student/Employee ID' },
  programDepartment: { permission: 'clinicStaff', label: 'Program/Department' },
  yearLevel: { permission: 'clinicStaff', label: 'Year Level' },
  guardianName: { permission: 'patient', label: 'Parent/Guardian' },
  spouseName: { permission: 'patient', label: 'Spouse' },
  nationality: { permission: 'patient', label: 'Nationality' },
  doctorOfChoice: { permission: 'patient', label: 'Doctor for Referral' },
  doctorContact: { permission: 'patient', label: 'Doctor Contact' },
  hospitalOfChoice: { permission: 'patient', label: 'Hospital for Referral' },
  hospitalContact: { permission: 'patient', label: 'Hospital Contact' },
  presentHistory: { permission: 'patient', label: 'Present History' },
  reviewOfSystems: { permission: 'patient', label: 'Review of Systems' },
  pastMedicalHistory: { permission: 'patient', label: 'Past Medical History' },
  familyHistory: { permission: 'patient', label: 'Family History' },
  psychosocialHistory: { permission: 'patient', label: 'Psychosocial History' },
  obGyneHistory: { permission: 'patient', label: 'OB/GYN History' },
  physicalExamination: { permission: 'nurse', label: 'Physical Examination' },
  laboratoryExaminations: { permission: 'doctor', label: 'Laboratory Examinations' },
  allergies: { permission: 'doctor', label: 'Allergies' },
  conditions: { permission: 'doctor', label: 'Medical Conditions' },
  medications: { permission: 'doctor', label: 'Current Medications' },
  vaccinations: { permission: 'nurse', label: 'Vaccinations' },
  screenings: { permission: 'nurse', label: 'Health Screenings' },
  emergencyContacts: { permission: 'patient', label: 'Emergency Contacts' },
};

function getCurrentUserRole(roles: string[] = []): UserRole {
  if (roles.includes('ADMINISTRATOR')) return 'ADMIN';
  if (roles.includes('DOCTOR')) return 'DOCTOR';
  if (roles.includes('CLINIC_NURSE')) return 'NURSE';
  if (roles.includes('CLINIC_STAFF')) return 'CLINIC_STAFF';
  if (roles.includes('DENTIST')) return 'DENTIST';
  return 'PATIENT';
}

function canEdit(field: string, userRole: UserRole): boolean {
  const config = fieldPermissions[field];
  if (!config) return userRole === 'ADMIN' || userRole === 'DOCTOR';
  const { permission } = config;
  if (permission === 'readonly') return false;
  if (permission === 'patient') return userRole === 'PATIENT' || userRole === 'ADMIN';
  if (permission === 'nurse') return userRole === 'NURSE' || userRole === 'DOCTOR' || userRole === 'ADMIN';
  if (permission === 'doctor') return userRole === 'DOCTOR' || userRole === 'ADMIN';
  if (permission === 'clinicStaff') return userRole === 'NURSE' || userRole === 'CLINIC_STAFF';
  return false;
}

function getPermissionIcon(permission: FieldPermission, _userRole: UserRole, editable: boolean) {
  if (!editable) return <Lock className="h-3.5 w-3.5 text-medical-300" />;
  if (permission === 'patient') return <User className="h-3.5 w-3.5 text-brokenshire-600" />;
  if (permission === 'nurse') return <Stethoscope className="h-3.5 w-3.5 text-medical-600" />;
  if (permission === 'doctor') return <Syringe className="h-3.5 w-3.5 text-danger-600" />;
  if (permission === 'clinicStaff') return <Stethoscope className="h-3.5 w-3.5 text-medical-600" />;
  return <Lock className="h-3.5 w-3.5 text-medical-300" />;
}

const emptyRecord: PatientHealthRecordInput = {
  guardianName: '', spouseName: '', nationality: '', doctorOfChoice: '', doctorContact: '',
  hospitalOfChoice: '', hospitalContact: '', presentHistory: '', reviewOfSystems: '',
  pastMedicalHistory: {}, familyHistory: {}, psychosocialHistory: {}, obGyneHistory: {},
  physicalExamination: { entries: [] }, laboratoryExaminations: { entries: [] },
  formMetadata: { formFamily: 'PATIENT_HEALTH_RECORD', sourceForms: [
    { audience: 'HIGH_SCHOOL', formCode: 'FRM-HAW-02', sourceRevision: 'Rev. 01' },
    { audience: 'HIGH_SCHOOL_EXAMINATION', formCode: 'FRM-HAW-03', sourceRevision: 'Rev. 02' },
    { audience: 'COLLEGE_FACULTY_STAFF', formCode: 'COLLEGE-HEALTH-RECORD', sourceRevision: 'paper reference' },
  ], digitalRevision: '2026-10-06' },
};

function datedSection(value: PatientHealthRecordInput['physicalExamination']): { entries: DatedClinicalEntry[] } {
  if (value && 'entries' in value && Array.isArray(value.entries)) return { entries: value.entries };
  const legacy = (value || {}) as Record<string, string>;
  return Object.keys(legacy).length
    ? { entries: [{ id: 'legacy', recordedAt: '', recordedBy: '', values: legacy }] }
    : { entries: [] };
}

function editableRecord(record?: PatientHealthRecord | null): PatientHealthRecordInput {
  if (!record) return { ...emptyRecord };
  return {
    guardianName: record.guardianName || '', spouseName: record.spouseName || '', nationality: record.nationality || '',
    doctorOfChoice: record.doctorOfChoice || '', doctorContact: record.doctorContact || '',
    hospitalOfChoice: record.hospitalOfChoice || '', hospitalContact: record.hospitalContact || '',
    presentHistory: record.presentHistory || '', reviewOfSystems: record.reviewOfSystems || '',
    pastMedicalHistory: record.pastMedicalHistory || {}, familyHistory: record.familyHistory || {},
    psychosocialHistory: record.psychosocialHistory || {}, obGyneHistory: record.obGyneHistory || {},
    physicalExamination: datedSection(record.physicalExamination),
    laboratoryExaminations: datedSection(record.laboratoryExaminations),
    formMetadata: record.formMetadata || emptyRecord.formMetadata,
  };
}

interface ChecklistProps {
  items: string[];
  value: HealthRecordChecklist;
  onChange: (value: HealthRecordChecklist) => void;
  relation?: boolean;
  detailLabel?: string;
  userRole: UserRole;
  fieldName: string;
}

function Checklist({ items, value, onChange, relation = false, detailLabel, userRole, fieldName }: ChecklistProps) {
  const editable = canEdit(fieldName, userRole);
  const config = fieldPermissions[fieldName];
  return (
    <Box
      sx={{
        display: 'grid',
        gap: 1,
        gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(3, 1fr)' },
        opacity: editable ? 1 : 0.6,
      }}
    >
      {items.map((item) => {
        const entry = value[item] || { answer: 'NOT_ANSWERED' as const };
        return (
          <Box
            key={item}
            sx={{
              p: 1.25,
              border: 1,
              borderColor: editable ? 'divider' : 'medical.200',
              borderRadius: 1,
              backgroundColor: editable ? 'background.paper' : 'medical.50',
            }}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
              <Typography variant="body2" sx={{ fontWeight: 700, flex: 1 }}>{item}</Typography>
              <Tooltip title={config?.label || fieldName}>
                {getPermissionIcon(config?.permission || 'readonly', userRole, editable)}
              </Tooltip>
            </Box>
            <Box sx={{ display: 'grid', gap: 1, gridTemplateColumns: relation ? '130px 1fr' : '130px 1fr' }}>
              <FormField
                select
                size="small"
                label="Answer"
                value={entry.answer || (entry.present ? 'YES' : 'NOT_ANSWERED')}
                onChange={(event) => editable && onChange({
                  ...value,
                  [item]: { ...entry, answer: event.target.value as typeof entry.answer, present: event.target.value === 'YES' }
                })}
                disabled={!editable}
              >
                <MenuItem value="NOT_ANSWERED">Not answered</MenuItem>
                <MenuItem value="YES">Yes</MenuItem>
                <MenuItem value="NO">No</MenuItem>
                <MenuItem value="UNKNOWN">Unknown</MenuItem>
              </FormField>
              <FormField
                size="small"
                label={relation ? 'Affected relative' : 'Remarks'}
                value={(relation ? entry.relation : entry.remarks) || ''}
                onChange={(event) => editable && onChange({
                  ...value,
                  [item]: { ...entry, [relation ? 'relation' : 'remarks']: event.target.value }
                })}
                disabled={!editable}
              />
            </Box>
            {detailLabel && (
              <FormField
                fullWidth
                size="small"
                sx={{ mt: 1 }}
                label={detailLabel}
                value={entry.details?.notes || ''}
                onChange={(event) => editable && onChange({
                  ...value,
                  [item]: { ...entry, details: { ...(entry.details || {}), notes: event.target.value } }
                })}
                disabled={!editable}
              />
            )}
          </Box>
        );
      })}
    </Box>
  );
}

interface DatedEntriesEditorProps {
  items: string[];
  entries: DatedClinicalEntry[];
  onChange: (entries: DatedClinicalEntry[]) => void;
  kind: string;
  userRole: UserRole;
  fieldName: string;
}

function DatedEntriesEditor({ items, entries, onChange, kind, userRole, fieldName }: DatedEntriesEditorProps) {
  const editable = canEdit(fieldName, userRole);
  const config = fieldPermissions[fieldName];
  const add = () => editable && onChange([...entries, { id: crypto.randomUUID(), recordedAt: new Date().toISOString().slice(0, 10), recordedBy: '', values: {} }]);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      {entries.map((entry, index) => (
        <Paper key={entry.id} variant="outlined" sx={{ p: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Typography variant="subtitle2">{kind} {index + 1}</Typography>
              <Tooltip title={config?.label || fieldName}>
                {getPermissionIcon(config?.permission || 'readonly', userRole, editable)}
              </Tooltip>
            </Box>
            {editable && (
              <Button type="button" variant="outlined" size="small" onClick={() => onChange(entries.filter((x) => x.id !== entry.id))}>
                <Trash2 className="h-3.5 w-3.5 mr-1" /> Remove
              </Button>
            )}
          </Box>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
              <FormField
                type="date"
                shrinkLabel
                size="small"
                label="Recorded date"
                value={entry.recordedAt?.slice(0, 10) || ''}
                onChange={(e) => editable && onChange(entries.map((x) => x.id === entry.id ? { ...x, recordedAt: e.target.value } : x))}
                disabled={!editable}
              />
              <FormField
                size="small"
                label="Recorded by"
                value={entry.recordedBy || ''}
                onChange={(e) => editable && onChange(entries.map((x) => x.id === entry.id ? { ...x, recordedBy: e.target.value } : x))}
                disabled={!editable}
              />
            </Box>
            <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)' } }}>
              {items.map((item) => (
                <FormField
                  key={item}
                  size="small"
                  label={item}
                  value={entry.values[item] || ''}
                  onChange={(e) => editable && onChange(entries.map((x) => x.id === entry.id ? { ...x, values: { ...x.values, [item]: e.target.value } } : x))}
                  disabled={!editable}
                />
              ))}
            </Box>
          </Box>
        </Paper>
      ))}
      {!entries.length && (
        <Alert severity="info" sx={{ opacity: editable ? 1 : 0.6 }}>
          No dated {kind.toLowerCase()} entries recorded.{editable ? '' : ' (Read-only view)'}
        </Alert>
      )}
      {editable && (
        <Box>
          <Button type="button" variant="outlined" onClick={add} startIcon={<ChevronDown className="h-3.5 w-3.5" />}>
            Add dated {kind.toLowerCase()}
          </Button>
        </Box>
      )}
    </Box>
  );
}

interface RecordEditorProps {
  patientId?: string;
  initial?: PatientHealthRecord | null;
  onClose: () => void;
  selfService?: boolean;
  sex?: string | null;
  userRole: UserRole;
}

export function RecordEditor({ patientId, initial, onClose, selfService = false, sex, userRole }: RecordEditorProps) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<PatientHealthRecordInput>(emptyRecord);
  const [section, setSection] = useState<'history' | 'exam' | 'labs'>(selfService ? 'history' : 'exam');
  useEffect(() => setForm(editableRecord(initial)), [initial]);

  const save = useMutation({
    mutationFn: () => selfService
      ? updateMyPatientHealthRecord(form)
      : updatePatientHealthRecord(patientId!, form),
    onSuccess: async () => {
      if (selfService) await queryClient.invalidateQueries({ queryKey: ['my-patient-profile'] });
      else await queryClient.invalidateQueries({ queryKey: ['patient', patientId] });
      onClose();
    },
  });

  const setText = (key: keyof PatientHealthRecordInput, value: string) =>
    setForm((current) => ({ ...current, [key]: value }));

  const historyEditable = canEdit('pastMedicalHistory', userRole) || canEdit('familyHistory', userRole) || canEdit('psychosocialHistory', userRole);
  const examEditable = canEdit('physicalExamination', userRole);
  const labsEditable = canEdit('laboratoryExaminations', userRole);
  const obGynEditable = canEdit('obGyneHistory', userRole);

  return (
    <Box component="form" onSubmit={(event) => { event.preventDefault(); save.mutate(); }}>
      <Tabs
        value={section}
        onChange={(_, value: 'history' | 'exam' | 'labs') => setSection(value)}
        sx={{ px: 2.5, borderBottom: 1, borderColor: 'divider' }}
      >
        {historyEditable && <Tab value="history" label="History" disabled={!historyEditable} />}
        {examEditable && <Tab value="exam" label="Exam" disabled={!examEditable} />}
        {labsEditable && <Tab value="labs" label="Laboratory" disabled={!labsEditable} />}
        {!historyEditable && !examEditable && !labsEditable && <Tab value="history" label="View Only" disabled />}
      </Tabs>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, p: 3 }}>
        {section === 'history' && (
          <>
            <Box
              sx={{
                display: 'grid',
                gap: 2,
                gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(3, 1fr)' },
                opacity: historyEditable ? 1 : 0.6,
              }}
            >
              {([
                ['guardianName', 'Parent / guardian', 'guardianName'],
                ['spouseName', 'Spouse', 'spouseName'],
                ['nationality', 'Nationality', 'nationality'],
                ['doctorOfChoice', 'Doctor for referral', 'doctorOfChoice'],
                ['doctorContact', 'Doctor contact number', 'doctorContact'],
                ['hospitalOfChoice', 'Hospital for referral', 'hospitalOfChoice'],
                ['hospitalContact', 'Hospital contact number', 'hospitalContact'],
              ] as const).map(([key, label, fieldName]) => (
                <FormField
                  key={key}
                  fullWidth
                  size="small"
                  label={label}
                  value={(form[key as keyof PatientHealthRecordInput] as string) || ''}
                  onChange={(e) => historyEditable && canEdit(fieldName, userRole) && setText(key as keyof PatientHealthRecordInput, e.target.value)}
                  disabled={!historyEditable || !canEdit(fieldName, userRole)}
                />
              ))}
            </Box>
            <FormField
              fullWidth
              multiline
              minRows={3}
              label="Present pertinent history"
              value={form.presentHistory || ''}
              onChange={(e) => historyEditable && setText('presentHistory', e.target.value)}
              disabled={!historyEditable}
            />
            <FormField
              fullWidth
              multiline
              minRows={3}
              label="Review of systems"
              value={form.reviewOfSystems || ''}
              onChange={(e) => historyEditable && setText('reviewOfSystems', e.target.value)}
              disabled={!historyEditable}
            />
            {sex === 'FEMALE' && obGynEditable && (
              <Box>
                <Typography variant="subtitle2" sx={{ mb: 1.5 }}>Menstrual and reproductive history</Typography>
                <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' } }}>
                  {[
                    ['menarcheAge', 'Menarche age', 'number'],
                    ['lastMenstrualPeriod', 'Last menstrual period', 'date'],
                    ['cycle', 'Cycle', 'text'],
                    ['flow', 'Flow', 'text'],
                    ['gravida', 'Gravida', 'number'],
                    ['para', 'Para', 'number'],
                    ['abortions', 'Abortions', 'number'],
                    ['previousDeliveryDate', 'Previous delivery', 'date'],
                    ['papSmearDate', 'Pap smear date', 'date'],
                    ['otherConcerns', 'Other concerns', 'text'],
                  ].map(([key, label, type]) => (
                    <FormField
                      key={key}
                      size="small"
                      type={type}
                      shrinkLabel={type === 'date'}
                      label={label}
                      value={String(form.obGyneHistory?.[key] || '')}
                      onChange={(e) => setForm({ ...form, obGyneHistory: { ...(form.obGyneHistory || {}), [key]: e.target.value } })}
                      disabled={!obGynEditable}
                    />
                  ))}
                </Box>
              </Box>
            )}
            <Box>
              <Typography variant="subtitle2" sx={{ mb: 1.5 }}>Past medical history</Typography>
              <Checklist
                items={medicalConditions}
                value={form.pastMedicalHistory || {}}
                onChange={(value) => historyEditable && setForm({ ...form, pastMedicalHistory: value })}
                userRole={userRole}
                fieldName="pastMedicalHistory"
              />
            </Box>
            <Box>
              <Typography variant="subtitle2" sx={{ mb: 1.5 }}>Family history</Typography>
              <Checklist
                items={familyConditions}
                value={form.familyHistory || {}}
                relation
                onChange={(value) => historyEditable && setForm({ ...form, familyHistory: value })}
                userRole={userRole}
                fieldName="familyHistory"
              />
            </Box>
            <Box>
              <Typography variant="subtitle2" sx={{ mb: 1.5 }}>Psychosocial history</Typography>
              <Checklist
                items={psychosocialItems}
                value={form.psychosocialHistory || {}}
                detailLabel="Conditional details (amount, frequency, type, since when, licence status, or safeguarding notes)"
                onChange={(value) => historyEditable && setForm({ ...form, psychosocialHistory: value })}
                userRole={userRole}
                fieldName="psychosocialHistory"
              />
            </Box>
          </>
        )}
        {section === 'exam' && (
          <DatedEntriesEditor
            kind="Physical examination"
            items={['Weight', 'Height', 'Blood pressure', 'Pulse rate', 'Temperature', ...examItems]}
            entries={datedSection(form.physicalExamination).entries}
            onChange={(entries) => examEditable && setForm({ ...form, physicalExamination: { entries } })}
            userRole={userRole}
            fieldName="physicalExamination"
          />
        )}
        {section === 'labs' && (
          <DatedEntriesEditor
            kind="Laboratory examination"
            items={labItems}
            entries={datedSection(form.laboratoryExaminations).entries}
            onChange={(entries) => labsEditable && setForm({ ...form, laboratoryExaminations: { entries } })}
            userRole={userRole}
            fieldName="laboratoryExaminations"
          />
        )}
        {save.isError && (
          <Alert severity="error">
            The health record could not be saved. Please review the entries and try again.
          </Alert>
        )}
      </Box>
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, px: 3, py: 2, borderTop: 1, borderColor: 'divider' }}>
        <Button type="button" variant="outlined" onClick={onClose}>Cancel</Button>
        <Button type="submit" loading={save.isPending} disabled={!historyEditable && !examEditable && !labsEditable}>
          <Save className="h-4 w-4" /> {selfService ? 'Submit health history' : 'Save health record'}
        </Button>
      </Box>
    </Box>
  );
}

function SectionCard({ title, description, children, icon, alert, action }: {
  title: string;
  description?: string;
  children: React.ReactNode;
  icon?: React.ReactNode;
  alert?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <Card title={title} description={description} action={action}>
      {alert}
      <Box sx={{ p: 2.5, display: 'flex', flexDirection: 'column', gap: 2 }}>
        {icon && <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>{icon}</Box>}
        {children}
      </Box>
    </Card>
  );
}

function DemographicsSection({ patient }: { patient: Patient }) {
  return (
    <SectionCard title="Demographics & Emergency Contacts">
      <Grid container spacing={3} sx={{ mb: 2 }}>
        <Grid size={{ xs: 12, sm: 6 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1.5 }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 600, color: 'primary.main' }}>Identity</Typography>
          </Box>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
            {([
              ['firstName', 'First Name'],
              ['middleName', 'Middle Name'],
              ['lastName', 'Last Name'],
              ['birthDate', 'Date of Birth'],
              ['sex', 'Sex'],
            ] as const).map(([field, label]) => (
              <Box key={field} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Box sx={{ minWidth: 140, color: 'text.secondary', fontSize: 13 }}>{label}</Box>
                <Box sx={{ flex: 1 }}>
                  <Typography variant="body2">
                    {field === 'birthDate' ? (patient[field as keyof Patient] ? new Date(patient[field as keyof Patient] as string).toLocaleDateString() : 'Not recorded')
                      : (patient[field as keyof Patient] as string) || 'Not recorded'}
                  </Typography>
                </Box>
              </Box>
            ))}
          </Box>
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1.5 }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 600, color: 'primary.main' }}>Contact & Institutional</Typography>
          </Box>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
            {([
              ['email', 'Institutional Email'],
              ['phone', 'Mobile Number'],
              ['landline', 'Landline'],
              ['address', 'Address'],
              ['institutionalId', patient.type === 'STUDENT' ? 'Student ID' : 'Employee ID'],
              ['programDepartment', patient.type === 'STUDENT' ? 'Program' : 'Department'],
              ['yearLevel', 'Year Level'],
            ] as const).map(([field, label]) => {
              const value = field === 'institutionalId'
                ? patient.studentProfile?.studentId || patient.employeeProfile?.employeeId
                : field === 'programDepartment'
                ? patient.studentProfile?.program || patient.employeeProfile?.department
                : field === 'yearLevel'
                ? patient.studentProfile?.yearLevel?.toString()
                : (patient[field as keyof Patient] as string) || '';
              return (
                <Box key={field} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Box sx={{ minWidth: 140, color: 'text.secondary', fontSize: 13 }}>{label}</Box>
                <Box sx={{ flex: 1 }}>
                    <Typography variant="body2">{value || 'Not recorded'}</Typography>
                  </Box>
                </Box>
              );
            })}
          </Box>
        </Grid>
      </Grid>
      <Divider sx={{ my: 2 }} />
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1.5 }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 600, color: 'primary.main' }}>Emergency Contacts</Typography>
      </Box>
      {patient.emergencyContacts?.length ? (
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Name</TableCell>
                <TableCell>Relationship</TableCell>
                <TableCell>Phone</TableCell>
                <TableCell>Address</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {patient.emergencyContacts.map((contact) => (
                <TableRow key={contact.id}>
                  <TableCell>{contact.name}</TableCell>
                  <TableCell>{contact.relationship}</TableCell>
                  <TableCell>{contact.phone}</TableCell>
                  <TableCell>{contact.address || '-'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      ) : (
        <Alert severity="info">No emergency contacts recorded.</Alert>
      )}
    </SectionCard>
  );
}

function prescribedMedicationRecords(patient: Patient) {
  return (patient.visits || [])
    .flatMap((visit) => (visit.consultations || []).flatMap((consultation) =>
      (consultation.prescriptions || []).flatMap((prescription) =>
        prescription.items.map((item) => ({
          ...item,
          prescribedAt: prescription.createdAt || consultation.createdAt,
          visitDate: visit.visitDate,
          prescriber: consultation.clinician?.displayName || visit.clinician?.displayName,
          instructions: prescription.instructions,
        })),
      ),
    ))
    .sort((a, b) => new Date(b.prescribedAt).getTime() - new Date(a.prescribedAt).getTime());
}

function ClinicalDataSection({ patient }: { patient: Patient }) {
  const healthRecord = patient.healthRecord;
  const medicationRecords = prescribedMedicationRecords(patient);

  return (
    <SectionCard title="Clinical Data" icon={<HeartPulse className="h-4 w-4" />}>
      <Grid container spacing={3}>
        <Grid size={{ xs: 12, lg: 6 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1.5 }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 600, color: 'primary.main' }}>Allergies</Typography>
          </Box>
          {patient.allergies?.length ? (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
              {patient.allergies.map((allergy) => (
                <Paper key={allergy.id} variant="outlined" sx={{ p: 1.5, display: 'flex', alignItems: 'center', gap: 2, borderLeft: 3, borderLeftColor: allergy.isActive ? 'error.main' : 'divider' }}>
                  <ShieldAlert className="h-5 w-5 text-error-main shrink-0" />
                  <Box sx={{ flex: 1 }}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>{allergy.allergen}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      {allergy.reaction || 'Reaction not specified'} {allergy.severity ? `· Severity: ${allergy.severity}` : ''}
                      {allergy.notes ? ` · ${allergy.notes}` : ''}
                    </Typography>
                  </Box>
                  <Chip size="small" label={allergy.isActive ? 'Active' : 'Historical'} color={allergy.isActive ? 'error' : 'default'} variant="outlined" />
                </Paper>
              ))}
            </Box>
          ) : (
            <Alert severity="info">No allergy records.</Alert>
          )}

          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1.5, mt: 3 }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 600, color: 'primary.main' }}>Medical Conditions</Typography>
          </Box>
          {patient.conditions?.length ? (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
              {patient.conditions.map((condition) => (
                <Paper key={condition.id} variant="outlined" sx={{ p: 1.5, display: 'flex', alignItems: 'flex-start', gap: 1.5 }}>
                  <Box sx={{ flex: 1 }}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>{condition.name}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      {condition.diagnosedAt ? `Diagnosed ${new Date(condition.diagnosedAt).toLocaleDateString()}` : 'Diagnosis date not recorded'}
                      {condition.resolvedAt ? ` · Resolved ${new Date(condition.resolvedAt).toLocaleDateString()}` : ''}
                      {condition.notes ? ` · ${condition.notes}` : ''}
                    </Typography>
                  </Box>
                  <Chip size="small" label={condition.isActive ? 'Active' : 'Historical'} color={condition.isActive ? 'warning' : 'default'} variant="outlined" />
                </Paper>
              ))}
            </Box>
          ) : (
            <Alert severity="info">No medical conditions recorded.</Alert>
          )}

          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1.5, mt: 3 }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 600, color: 'primary.main' }}>Current Medications</Typography>
          </Box>
          <Alert severity="info">
            Active or discontinued status is not tracked separately. Entries below are historical prescriptions and should not be treated as a confirmed current medication list.
          </Alert>
          {medicationRecords.length ? (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
              {medicationRecords.map((medication) => (
                <Paper key={medication.id} variant="outlined" sx={{ p: 1.5 }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap' }}>
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>{medication.medicineName}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      Prescribed {new Date(medication.prescribedAt).toLocaleDateString()}
                    </Typography>
                  </Box>
                  <Typography variant="body2" color="text.secondary">
                    {[medication.dosage, medication.frequency, medication.duration, medication.quantity ? `Qty ${medication.quantity}` : ''].filter(Boolean).join(' · ') || 'Prescription details not recorded'}
                  </Typography>
                  {medication.prescriber && <Typography variant="caption" color="text.secondary">Prescriber: {medication.prescriber}</Typography>}
                  {medication.instructions && <Typography variant="caption" sx={{ display: 'block' }} color="text.secondary">Instructions: {medication.instructions}</Typography>}
                </Paper>
              ))}
            </Box>
          ) : (
            <Typography variant="body2" color="text.secondary">No prescriptions recorded.</Typography>
          )}
        </Grid>

        <Grid size={{ xs: 12, lg: 6 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1.5 }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 600, color: 'primary.main' }}>Vaccinations</Typography>
          </Box>
          {patient.vaccinations?.length ? (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Vaccine</TableCell>
                    <TableCell>Dose</TableCell>
                    <TableCell>Received</TableCell>
                    <TableCell>Next due</TableCell>
                    <TableCell>Provider</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {patient.vaccinations!.slice().sort((a, b) => new Date(b.receivedAt).getTime() - new Date(a.receivedAt).getTime()).map((v) => (
                    <TableRow key={v.id}>
                      <TableCell>{v.vaccineName}</TableCell>
                      <TableCell>{v.dose}</TableCell>
                      <TableCell>{new Date(v.receivedAt).toLocaleDateString()}</TableCell>
                      <TableCell>{v.nextDueAt ? new Date(v.nextDueAt).toLocaleDateString() : '-'}</TableCell>
                      <TableCell>{v.sourceProvider || '-'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          ) : (
            <Alert severity="info">No vaccination records.</Alert>
          )}

          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1.5, mt: 3 }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 600, color: 'primary.main' }}>Health Screenings</Typography>
          </Box>
          {patient.screenings?.length ? (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Type</TableCell>
                    <TableCell>Date</TableCell>
                    <TableCell>Result</TableCell>
                    <TableCell>Findings</TableCell>
                    <TableCell>Recommendations</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {patient.screenings!.slice().sort((a, b) => new Date(b.screenedAt).getTime() - new Date(a.screenedAt).getTime()).map((s) => (
                    <TableRow key={s.id}>
                      <TableCell>{s.screeningType}</TableCell>
                      <TableCell>{new Date(s.screenedAt).toLocaleDateString()}</TableCell>
                      <TableCell>
                        <Badge variant={s.result === 'NORMAL' ? 'success' : s.result === 'ABNORMAL' ? 'danger' : 'neutral'}>{s.result}</Badge>
                      </TableCell>
                      <TableCell>{s.findings || '-'}</TableCell>
                      <TableCell>{s.recommendations || '-'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          ) : (
            <Alert severity="info">No screening records.</Alert>
          )}
        </Grid>

        <Grid size={{ xs: 12 }}>
          <Divider sx={{ my: 2 }} />
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1.5 }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 600, color: 'primary.main' }}>Health Record (Structured Clinical Form)</Typography>
            <Typography variant="caption" color="text.secondary">Patient history and clinician examination entries are separately owned.</Typography>
          </Box>
          {healthRecord ? (
            <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: '1fr', lg: 'repeat(2, 1fr)' } }}>
              <Box>
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>History</Typography>
                </Box>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  {([
                    ['presentHistory', 'Present History'],
                    ['reviewOfSystems', 'Review of Systems'],
                    ['pastMedicalHistory', 'Past Medical History'],
                    ['familyHistory', 'Family History'],
                    ['psychosocialHistory', 'Psychosocial History'],
                    ['obGyneHistory', 'OB/GYN History'],
                  ] as const).map(([field, label]) => {
                    const value = healthRecord[field as keyof PatientHealthRecord];
                    return (
                      <Box key={field} sx={{ p: 1.5, border: 1, borderColor: 'divider', borderRadius: 1 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>{label}</Typography>
                        </Box>
                        <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'pre-wrap' }}>
                          {typeof value === 'object' && value !== null
                            ? Object.entries(value as Record<string, unknown>)
                                .filter(([, v]) => v && (typeof v === 'string' ? v : (v as Record<string, unknown>).answer === 'YES'))
                                .map(([k, v]) => `${k}: ${typeof v === 'string' ? v : (v as Record<string, unknown>).answer}`).join('; ') || 'None recorded'
                            : value || 'Not recorded'}
                        </Typography>
                      </Box>
                    );
                  })}
                </Box>
              </Box>
              <Box>
                <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 600 }}>Examinations (clinician-entered)</Typography>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  {([
                    ['physicalExamination', 'Physical Examination'],
                    ['laboratoryExaminations', 'Laboratory Examinations'],
                  ] as const).map(([field, label]) => {
                    const value = healthRecord[field as keyof PatientHealthRecord] as { entries?: DatedClinicalEntry[] } | null;
                    const entries = value?.entries || [];
                    return (
                      <Box key={field} sx={{ p: 1.5, border: 1, borderColor: 'divider', borderRadius: 1 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>{label}</Typography>
                        </Box>
                        {entries.length ? (
                          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, maxHeight: 300, overflow: 'auto' }}>
                            {entries.map((entry) => (
                              <Paper key={entry.id} variant="outlined" sx={{ p: 1 }}>
                                <Typography variant="caption" color="text.secondary">{new Date(entry.recordedAt).toLocaleDateString()}</Typography>
                                <Box sx={{ display: 'grid', gap: 0.5, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)' }, mt: 0.5 }}>
                                  {Object.entries(entry.values).map(([k, v]) => v && (
                                    <Box key={k} sx={{ fontSize: 12 }}><strong>{k}:</strong> {v}</Box>
                                  ))}
                                </Box>
                              </Paper>
                            ))}
                          </Box>
                        ) : (
                          <Typography variant="body2" color="text.secondary">No entries recorded.</Typography>
                        )}
                      </Box>
                    );
                  })}
                </Box>
              </Box>
            </Box>
          ) : (
            <Alert severity="info">Health record not started.</Alert>
          )}
        </Grid>
        <Grid size={{ xs: 12 }}>
          <Divider sx={{ my: 2 }} />
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1.5 }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 600, color: 'primary.main' }}>Previous Medical History</Typography>
            <Chip size="small" variant="outlined" label="Read-only historical information" />
          </Box>
          {patient.medicalHistories?.length ? (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
              {patient.medicalHistories.map((history) => (
                <Paper key={history.id} variant="outlined" sx={{ p: 1.5 }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap' }}>
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>{history.summary}</Typography>
                    <Typography variant="caption" color="text.secondary">{new Date(history.recordedAt).toLocaleDateString()}</Typography>
                  </Box>
                  {history.notes && <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{history.notes}</Typography>}
                  {!history.isActive && <Chip size="small" label="Historical" sx={{ mt: 1 }} />}
                </Paper>
              ))}
            </Box>
          ) : (
            <Alert severity="info">No previous medical-history entries recorded.</Alert>
          )}
        </Grid>
      </Grid>
    </SectionCard>
  );
}

function EncounterHistorySection({ patient }: { patient: Patient }) {
  const [selectedTab, setSelectedTab] = useState('visits');
  const consultations = (patient.visits || []).flatMap((visit) =>
    (visit.consultations || []).map((consultation) => ({ visit, consultation })),
  );

  return (
    <SectionCard title="Encounter History" description="Clinical encounters and issued documents are historical, read-only records." icon={<Stethoscope className="h-4 w-4" />}>
      <Tabs value={selectedTab} onChange={(_, value: string) => setSelectedTab(value)} sx={{ mb: 2 }} variant="scrollable" scrollButtons="auto">
        <Tab value="visits" label="Clinic Visits" />
        <Tab value="consultations" label="Consultations" />
        <Tab value="certificates" label="Certificates" />
        <Tab value="clearances" label="Clearances" />
        <Tab value="dental" label="Dental Records" />
      </Tabs>

      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        {selectedTab === 'visits' && <Box id="visits">
          <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 1.5, color: 'primary.main' }}>Clinic Visits</Typography>
          {patient.visits?.length ? (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Date</TableCell>
                    <TableCell>Chief Complaint</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell>Clinician</TableCell>
                    <TableCell>Vital Signs</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {patient.visits!.slice().sort((a, b) => new Date(b.visitDate).getTime() - new Date(a.visitDate).getTime()).map((visit) => (
                    <TableRow key={visit.id} hover>
                      <TableCell>{new Date(visit.visitDate).toLocaleDateString()}</TableCell>
                      <TableCell>{visit.chiefComplaint || 'Clinic visit'}</TableCell>
                      <TableCell><StatusChip state={visit.status as 'OPEN' | 'IN_CONSULTATION' | 'COMPLETED' | 'CANCELLED' | 'ARCHIVED'} /></TableCell>
                      <TableCell>{visit.clinician?.displayName || '-'}</TableCell>
                      <TableCell>
                        {visit.vitalSigns && visit.vitalSigns.length > 0 ? (
                          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                            {visit.vitalSigns.map((vital) => {
                              const values = [
                                vital.temperatureC != null ? `Temp ${vital.temperatureC}°C` : '',
                                vital.systolicBp != null && vital.diastolicBp != null ? `BP ${vital.systolicBp}/${vital.diastolicBp}` : '',
                                vital.pulseRate != null ? `Pulse ${vital.pulseRate}` : '',
                                vital.respiratoryRate != null ? `Resp ${vital.respiratoryRate}` : '',
                                vital.oxygenSaturation != null ? `SpO2 ${vital.oxygenSaturation}%` : '',
                                vital.heightCm != null ? `Height ${vital.heightCm} cm` : '',
                                vital.weightKg != null ? `Weight ${vital.weightKg} kg` : '',
                              ].filter(Boolean);
                              return (
                                <Typography key={vital.id} variant="caption" color="text.secondary">
                                  {new Date(vital.recordedAt).toLocaleString()}: {values.join(' · ') || 'No measurements'}
                                </Typography>
                              );
                            })}
                          </Box>
                        ) : (
                          <Typography variant="caption" color="text.secondary">Not recorded</Typography>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          ) : (
            <Alert severity="info">No clinic visits recorded.</Alert>
          )}
        </Box>}

        {selectedTab === 'consultations' && <Box id="consultations">
          <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 1.5, color: 'primary.main' }}>Consultations</Typography>
          {consultations.length ? (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
              {consultations.map(({ visit, consultation }) => (
                <Paper key={consultation.id} variant="outlined" sx={{ p: 2 }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap', mb: 1 }}>
                    <Typography variant="subtitle2">{new Date(visit.visitDate).toLocaleDateString()} · {visit.chiefComplaint || 'Clinic visit'}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      {consultation.clinician?.displayName || visit.clinician?.displayName || 'Clinician not recorded'}
                    </Typography>
                  </Box>
                  {([
                    ['Subjective', consultation.subjective],
                    ['Objective', consultation.objective],
                    ['Assessment', consultation.assessment],
                    ['Plan', consultation.plan],
                    ['Nursing diagnosis', consultation.nursingDiagnosis],
                    ['Nursing intervention', consultation.nursingIntervention],
                    ['Medical diagnosis', consultation.medicalDiagnosis],
                    ['Medical intervention', consultation.medicalIntervention],
                    ['Evaluation', consultation.evaluation],
                    ['Cues', consultation.cues],
                  ] as const).filter(([, value]) => value).map(([label, value]) => (
                    <Box key={label} sx={{ mb: 1 }}>
                      <Typography variant="caption" sx={{ fontWeight: 700 }}>{label}</Typography>
                      <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'pre-wrap' }}>{value}</Typography>
                    </Box>
                  ))}
                  {consultation.diagnoses?.length ? (
                    <Box sx={{ mb: 1 }}>
                      <Typography variant="caption" sx={{ fontWeight: 700 }}>Diagnoses</Typography>
                      <Typography variant="body2" color="text.secondary">
                        {consultation.diagnoses.map((diagnosis) => [
                          diagnosis.code,
                          diagnosis.description,
                          diagnosis.notes,
                        ].filter(Boolean).join(' — ')).join('; ')}
                      </Typography>
                    </Box>
                  ) : null}
                  {consultation.treatments?.length ? (
                    <Box sx={{ mb: 1 }}>
                      <Typography variant="caption" sx={{ fontWeight: 700 }}>Treatments</Typography>
                      <Typography variant="body2" color="text.secondary">
                        {consultation.treatments.map((treatment) => [treatment.description, treatment.notes].filter(Boolean).join(' — ')).join('; ')}
                      </Typography>
                    </Box>
                  ) : null}
                  {consultation.prescriptions?.flatMap((prescription) => prescription.items).length ? (
                    <Box>
                      <Typography variant="caption" sx={{ fontWeight: 700 }}>Prescriptions</Typography>
                      <Typography variant="body2" color="text.secondary">
                        {consultation.prescriptions.map((prescription) => {
                          const items = prescription.items
                            .map((item) => `${item.medicineName} — ${[item.dosage, item.frequency, item.duration].filter(Boolean).join(', ')}`)
                            .join('; ');
                          return [items, prescription.instructions].filter(Boolean).join(' · ');
                        }).join('; ')}
                      </Typography>
                    </Box>
                  ) : null}
                </Paper>
              ))}
            </Box>
          ) : (
            <Alert severity="info">No consultations recorded.</Alert>
          )}
        </Box>}

        {selectedTab === 'certificates' && <Box id="certificates">
          <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 1.5, color: 'primary.main' }}>Medical Certificates</Typography>
          {patient.certificates?.length ? (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Type</TableCell>
                    <TableCell>Certificate #</TableCell>
                    <TableCell>Purpose</TableCell>
                    <TableCell>Issued</TableCell>
                    <TableCell>Valid Until</TableCell>
                    <TableCell>Fitness Status</TableCell>
                    <TableCell>Findings / Recommendations</TableCell>
                    <TableCell>Issued By</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {patient.certificates!.slice().sort((a, b) => new Date(b.issuedAt).getTime() - new Date(a.issuedAt).getTime()).map((cert) => (
                    <TableRow key={cert.id} hover>
                      <TableCell>{cert.type.replace(/_/g, ' ')}</TableCell>
                      <TableCell>{cert.certificateNumber || '-'}</TableCell>
                      <TableCell>{cert.purpose}</TableCell>
                      <TableCell>{new Date(cert.issuedAt).toLocaleDateString()}</TableCell>
                      <TableCell>{cert.validUntil ? new Date(cert.validUntil).toLocaleDateString() : '-'}</TableCell>
                      <TableCell>
                        {cert.fitnessStatus && <Badge variant={cert.fitnessStatus === 'FIT' ? 'success' : 'warning'}>{cert.fitnessStatus}</Badge>}
                      </TableCell>
                      <TableCell>{[cert.findings, cert.recommendations, cert.remarks].filter(Boolean).join(' · ') || '-'}</TableCell>
                      <TableCell>{cert.issuedBy?.displayName || cert.physicianName || '-'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          ) : (
            <Alert severity="info">No certificates issued.</Alert>
          )}
        </Box>}

        {selectedTab === 'clearances' && <Box id="clearances">
          <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 1.5, color: 'primary.main' }}>Clearances</Typography>
          {patient.clearances?.length ? (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Type</TableCell>
                    <TableCell>Academic Year</TableCell>
                    <TableCell>Semester</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell>Issued</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {patient.clearances!.slice().sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).map((clr) => (
                    <TableRow key={clr.id} hover>
                      <TableCell>{clr.type.replace(/_/g, ' ')}</TableCell>
                      <TableCell>{clr.academicYear?.label || '-'}</TableCell>
                      <TableCell>{clr.semester?.label || '-'}</TableCell>
                      <TableCell><StatusChip state={clr.status as 'PENDING' | 'APPROVED' | 'DENIED' | 'ISSUED' | 'EXPIRED' | 'ARCHIVED'} /></TableCell>
                      <TableCell>{clr.issuedAt ? new Date(clr.issuedAt).toLocaleDateString() : '-'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          ) : (
            <Alert severity="info">No clearances recorded.</Alert>
          )}
        </Box>}

        {selectedTab === 'dental' && <Box id="dental">
          <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 1.5, color: 'primary.main' }}>Dental Records</Typography>
          {patient.dentalRecords?.length ? (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Date</TableCell>
                    <TableCell>Oral Condition</TableCell>
                    <TableCell>Recommendation</TableCell>
                    <TableCell>Dentist</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {patient.dentalRecords!.slice().sort((a, b) => new Date(b.examinedAt).getTime() - new Date(a.examinedAt).getTime()).map((dental) => (
                    <TableRow key={dental.id} hover>
                      <TableCell>{new Date(dental.examinedAt).toLocaleDateString()}</TableCell>
                      <TableCell>{dental.oralCondition?.replace(/_/g, ' ') || '-'}</TableCell>
                      <TableCell>{dental.recommendation?.replace(/_/g, ' ') || '-'}</TableCell>
                      <TableCell>{dental.dentistName || '-'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          ) : (
            <Alert severity="info">No dental records.</Alert>
          )}
        </Box>}
      </Box>
    </SectionCard>
  );
}

function DocumentsSection({ patientId }: { patientId: string }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [expiresAt, setExpiresAt] = useState('');
  const [confirming, setConfirming] = useState<string | null>(null);
  const { data: documents, isLoading, isError } = useQuery({
    queryKey: ['patient-documents', patientId],
    queryFn: () => getPatientDocuments(patientId),
    enabled: !!patientId,
  });
  const download = useMutation({
    mutationFn: ({ id, filename }: { id: string; filename: string }) => downloadPrivateDocument(id, filename),
  });
  const upload = useMutation({ mutationFn: () => uploadPatientDocument(patientId, file!, expiresAt), onSuccess: async () => { setFile(null); setExpiresAt(''); await queryClient.invalidateQueries({ queryKey: ['patient-documents', patientId] }); } });
  const remove = useMutation({ mutationFn: deletePrivateDocument, onSuccess: async () => { setConfirming(null); await queryClient.invalidateQueries({ queryKey: ['patient-documents', patientId] }); } });
  const canManage = Boolean(user?.roles.some((role) => ['CLINIC_NURSE', 'CLINIC_STAFF', 'DOCTOR'].includes(role)));

  return (
    <SectionCard title="Documentation" description="Private patient documents. Access is authorized and audited." icon={<FileText className="h-4 w-4" />}>
      {canManage && <Box component="form" onSubmit={(event) => { event.preventDefault(); if (file && !upload.isPending) upload.mutate(); }} sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center', p: 1.5, border: 1, borderColor: 'divider', borderRadius: 1 }}>
        <input id="patient-document-upload" hidden type="file" accept="application/pdf,image/png,image/jpeg" onChange={(event) => { setFile(event.target.files?.[0] || null); upload.reset(); }} />
        <Button type="button" size="small" variant="outlined" startIcon={<Upload className="h-3.5 w-3.5" />} onClick={() => document.getElementById('patient-document-upload')?.click()}>{file?.name || 'Choose PDF or image'}</Button>
        <FormField size="small" type="date" label="Expires (optional)" value={expiresAt} onChange={(event) => setExpiresAt(event.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
        <Button type="submit" size="small" disabled={!file || upload.isPending} loading={upload.isPending}>Upload privately</Button>
        <Typography variant="caption" color="text.secondary">PDF, PNG, or JPEG · maximum 5 MB</Typography>
      </Box>}
      {upload.isError && <Alert severity="error">{upload.error instanceof Error ? upload.error.message : 'Upload failed. Check the file type, size, and your access.'}</Alert>}
      {isLoading ? (
        <LoadingState label="Loading documents..." />
      ) : isError ? (
        <Alert severity="error">Unable to load documents for this patient.</Alert>
      ) : documents?.length ? (
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Filename</TableCell>
                <TableCell>Type</TableCell>
                <TableCell>Size</TableCell>
                <TableCell>Uploaded</TableCell>
                <TableCell>Expires</TableCell>
                <TableCell>Uploader</TableCell>
                <TableCell>Privacy</TableCell>
                <TableCell>Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {documents.map((doc) => (
                <TableRow key={doc.id} hover>
                  <TableCell>{doc.filename}</TableCell>
                  <TableCell>{doc.mimeType}</TableCell>
                  <TableCell>{(doc.sizeBytes / 1024).toFixed(1)} KB</TableCell>
                  <TableCell>{new Date(doc.createdAt).toLocaleDateString()}</TableCell>
                  <TableCell>{doc.expiresAt ? new Date(doc.expiresAt).toLocaleDateString() : '—'}</TableCell>
                  <TableCell>{doc.createdBy?.displayName || 'Clinic record'}<Typography variant="caption" sx={{ display: 'block' }} color="text.secondary">{doc.createdBy?.email || ''}</Typography></TableCell>
                  <TableCell>
                    <Badge variant={doc.isPrivate ? 'warning' : 'success'}>
                      {doc.isPrivate ? 'Private' : 'Shared'}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {['application/pdf', 'image/png', 'image/jpeg'].includes(doc.mimeType) && <Button size="small" variant="text" startIcon={<Eye className="h-3.5 w-3.5" />} onClick={() => previewPrivateDocument(doc.id, doc.filename)}>Preview</Button>}
                    <Button
                      size="small"
                      variant="text"
                      startIcon={<Download className="h-3.5 w-3.5" />}
                      loading={download.isPending}
                      onClick={() => {
                        download.reset();
                        download.mutate({ id: doc.id, filename: doc.filename });
                      }}
                    >
                      Download
                    </Button>
                    {canManage && <Button size="small" color="error" variant="text" startIcon={<Trash2 className="h-3.5 w-3.5" />} onClick={() => setConfirming(doc.id)}>Delete</Button>}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      ) : !isLoading && !isError && (
        <Alert severity="info">No documents uploaded for this patient.</Alert>
      )}
      {download.isError && <Alert severity="error">The document could not be downloaded. Please try again or contact the clinic.</Alert>}
      {remove.isError && <Alert severity="error">The document could not be deleted. It may be retained because it is linked to clinical evidence or a certificate.</Alert>}
      <Modal open={Boolean(confirming)} onClose={() => setConfirming(null)} title="Delete private document" description="This cannot be undone. Linked clinical documents are retained and cannot be deleted."><Box sx={{ p: 3, display: 'flex', justifyContent: 'flex-end', gap: 1 }}><Button variant="outlined" onClick={() => setConfirming(null)}>Cancel</Button><Button color="error" loading={remove.isPending} onClick={() => confirming && remove.mutate(confirming)}>Delete document</Button></Box></Modal>
    </SectionCard>
  );
}

function ClinicalHistoryTimeline({ patient, patientId }: { patient: Patient; patientId: string }) {
  const { data: documents, isLoading, isError } = useQuery({
    queryKey: ['patient-documents', patientId],
    queryFn: () => getPatientDocuments(patientId),
    enabled: Boolean(patientId),
  });
  const timeline = [
    ...(patient.medicalHistories || []).map((history) => ({
      id: `history-${history.id}`,
      date: history.recordedAt,
      category: 'Medical history',
      title: history.summary,
      detail: history.notes || '',
    })),
    ...(patient.visits || []).flatMap((visit) => [
      {
        id: `visit-${visit.id}`,
        date: visit.visitDate,
        category: 'Clinic visit',
        title: visit.chiefComplaint || 'Clinic visit',
        detail: `${visit.status.replace(/_/g, ' ')}${visit.clinician?.displayName ? ` · ${visit.clinician.displayName}` : ''}`,
      },
      ...(visit.consultations || []).map((consultation) => ({
        id: `consultation-${consultation.id}`,
        date: consultation.createdAt,
        category: 'Consultation',
        title: consultation.assessment || consultation.medicalDiagnosis || consultation.nursingDiagnosis || visit.chiefComplaint || 'Consultation',
        detail: consultation.plan || consultation.medicalIntervention || consultation.nursingIntervention || '',
      })),
    ]),
    ...(patient.vaccinations || []).map((vaccination) => ({
      id: `vaccination-${vaccination.id}`,
      date: vaccination.receivedAt,
      category: 'Vaccination',
      title: `${vaccination.vaccineName} · ${vaccination.dose}`,
      detail: vaccination.sourceProvider || '',
    })),
    ...(patient.screenings || []).map((screening) => ({
      id: `screening-${screening.id}`,
      date: screening.screenedAt,
      category: 'Screening',
      title: `${screening.screeningType} · ${screening.result}`,
      detail: screening.findings || screening.recommendations || '',
    })),
    ...(patient.certificates || []).map((certificate) => ({
      id: `certificate-${certificate.id}`,
      date: certificate.issuedAt,
      category: 'Certificate',
      title: `${certificate.type.replace(/_/g, ' ')} · ${certificate.purpose}`,
      detail: certificate.certificateNumber || '',
    })),
    ...(documents || []).map((document) => ({
      id: `document-${document.id}`,
      date: document.createdAt,
      category: 'Uploaded document',
      title: document.filename,
      detail: document.mimeType,
    })),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  return (
    <SectionCard title="Clinical History Timeline" description="Read-only chronology of documented care and records." icon={<Clock className="h-4 w-4" />}>
      {isLoading ? <LoadingState label="Loading clinical history..." /> : (
        <>
          {isError && <Alert severity="error">Uploaded documents could not be loaded into the clinical timeline.</Alert>}
          {timeline.length ? (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, maxHeight: 600, overflow: 'auto' }}>
              {timeline.map((entry) => (
                <Paper key={entry.id} variant="outlined" sx={{ p: 1.5, display: 'flex', gap: 2 }}>
                  <Box sx={{ minWidth: 92 }}>
                    <Typography variant="caption" color="text.secondary">{new Date(entry.date).toLocaleDateString()}</Typography>
                    <Typography variant="caption" sx={{ display: 'block' }} color="text.secondary">{new Date(entry.date).toLocaleTimeString()}</Typography>
                  </Box>
                  <Divider orientation="vertical" flexItem />
                  <Box sx={{ minWidth: 0 }}>
                    <Chip size="small" variant="outlined" label={entry.category} sx={{ mb: 0.5 }} />
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>{entry.title}</Typography>
                    {entry.detail && <Typography variant="caption" color="text.secondary">{entry.detail}</Typography>}
                  </Box>
                </Paper>
              ))}
            </Box>
          ) : !isError && <Alert severity="info">No clinical history entries recorded.</Alert>}
        </>
      )}
    </SectionCard>
  );
}

function AuditTrailSection({ patientId }: { patientId: string }) {
  const { data: auditLogs, isLoading, isError } = useQuery({
    queryKey: ['patient-audit', patientId],
    queryFn: () => getAuditLogs(undefined, 'Patient', patientId),
    enabled: !!patientId,
  });

  return (
    <SectionCard title="Audit History" description="Administrator-only timeline of patient-record changes">
      {isLoading ? (
        <LoadingState label="Loading audit trail..." />
      ) : isError ? (
        <Alert severity="error">Unable to load the patient audit history.</Alert>
      ) : auditLogs?.length ? (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, maxHeight: 500, overflow: 'auto' }}>
          {auditLogs!.slice(0, 50).map((log) => (
            <Paper key={log.id} variant="outlined" sx={{ p: 1.5, display: 'flex', gap: 2, alignItems: 'flex-start' }}>
              <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.5, minWidth: 60 }}>
                <Clock className="h-4 w-4 text-medical-500" />
                <Typography variant="caption" color="text.secondary">{new Date(log.createdAt).toLocaleDateString()}</Typography>
                <Typography variant="caption" color="text.secondary">{new Date(log.createdAt).toLocaleTimeString()}</Typography>
              </Box>
              <Divider orientation="vertical" flexItem sx={{ mx: 1 }} />
              <Box sx={{ flex: 1 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                  <Badge variant="info">{log.action}</Badge>
                  <Badge variant="neutral">{log.entity}</Badge>
                  {log.entityId && <Typography variant="caption" color="text.secondary">{log.entityId.slice(0, 8)}...</Typography>}
                </Box>
                <Typography variant="body2" color="text.secondary">
                  Performed by {log.actor?.displayName || 'System'} ({log.actor?.email || 'N/A'})
                </Typography>
              </Box>
            </Paper>
          ))}
          {auditLogs!.length > 50 && (
            <Typography variant="caption" color="text.secondary" sx={{ textAlign: 'center', py: 1 }}>
              Showing 50 of {auditLogs.length} entries.
            </Typography>
          )}
        </Box>
      ) : (
        <Alert severity="info">No audit trail entries found.</Alert>
      )}
    </SectionCard>
  );
}

export function PatientProfilePage() {
  const { id = '' } = useParams();
  const { user } = useAuth();
  const [editingProfile, setEditingProfile] = useState(false);
  const [editingHealthRecord, setEditingHealthRecord] = useState(false);
  const [profileForm, setProfileForm] = useState({
    firstName: '', middleName: '', lastName: '', email: '', phone: '', landline: '', address: '', sex: '',
    institutionalId: '', programDepartment: '', yearLevel: '',
  });
  const userRole = useMemo(() => getCurrentUserRole(user?.roles), [user?.roles]);
  const queryClient = useQueryClient();

  const patient = useQuery({
    queryKey: ['patient', id],
    queryFn: () => getPatient(id),
    enabled: Boolean(id),
  });

  const saveProfile = useMutation({
    mutationFn: () => {
      const current = patient.data;
      if (!current) throw new Error('Patient profile is not available.');
      return updatePatient(id, {
        firstName: profileForm.firstName,
        middleName: profileForm.middleName || undefined,
        lastName: profileForm.lastName,
        email: profileForm.email || undefined,
        phone: profileForm.phone || undefined,
        landline: profileForm.landline || undefined,
        address: profileForm.address || undefined,
        sex: profileForm.sex || undefined,
        studentId: current.type === 'STUDENT' ? profileForm.institutionalId || undefined : undefined,
        employeeId: current.type !== 'STUDENT' ? profileForm.institutionalId || undefined : undefined,
        program: current.type === 'STUDENT' ? profileForm.programDepartment || undefined : undefined,
        department: current.type !== 'STUDENT' ? profileForm.programDepartment || undefined : undefined,
        yearLevel: current.type === 'STUDENT' && profileForm.yearLevel ? Number(profileForm.yearLevel) : undefined,
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['patient', id] });
      await queryClient.invalidateQueries({ queryKey: ['patients'] });
      setEditingProfile(false);
    },
  });

  if (patient.isLoading) return <LoadingState label="Loading patient profile..." />;
  if (patient.isError || !patient.data) return <ErrorState message="Unable to load this patient profile." />;

  const record = patient.data;
  const archived = Boolean(record.deletedAt || record.archiveStatus === 'ARCHIVED');
  const fullName = [record.firstName, record.middleName, record.lastName].filter(Boolean).join(' ');

  const openProfileEditor = () => {
    setProfileForm({
      firstName: record.firstName,
      middleName: record.middleName || '',
      lastName: record.lastName,
      email: record.email || '',
      phone: record.phone || '',
      landline: record.landline || '',
      address: record.address || '',
      sex: record.sex || '',
      institutionalId: record.studentProfile?.studentId || record.employeeProfile?.employeeId || '',
      programDepartment: record.studentProfile?.program || record.employeeProfile?.department || '',
      yearLevel: record.studentProfile?.yearLevel ? String(record.studentProfile.yearLevel) : '',
    });
    setEditingProfile(true);
  };

  return (
    <div className="space-y-6">
      <Link to="/patients" className="inline-flex items-center gap-2 text-[12px] font-semibold text-medical-500 hover:text-brokenshire-700">
        <ArrowLeft className="h-4 w-4" /> Patients
      </Link>

      <header className="flex flex-col gap-4 border-b border-medical-200 pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-brokenshire-600">Patient profile</p>
            <StatusChip state={archived ? 'ARCHIVED' : 'ACTIVE'} />
          </div>
          <h1 className="mt-2 text-[26px] font-semibold tracking-tight text-medical-900">{fullName}</h1>
          <p className="mt-1 text-[13px] text-medical-500">
            {record.patientNumber} <span className="mx-2 text-medical-300">•</span> {record.studentProfile?.program || record.employeeProfile?.department || record.type}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(userRole === 'NURSE' || userRole === 'CLINIC_STAFF') && (
            <Button variant="outlined" onClick={openProfileEditor} disabled={archived}>
            <Pencil className="h-4 w-4" />
            Edit patient information
            </Button>
          )}
          {(userRole === 'NURSE' || userRole === 'DOCTOR') && (
            <Button onClick={() => setEditingHealthRecord(true)} disabled={archived}>
            <ClipboardPlus className="h-4 w-4" />
            Add examination results
            </Button>
          )}
        </div>
      </header>

      {archived && <Alert severity="warning">This patient is archived and cannot be selected for active care. Restore the record from Patient Management to resume care.</Alert>}

      <div className="grid gap-5 lg:grid-cols-[1.25fr_0.75fr]">
        <div className="space-y-5">
          <DemographicsSection patient={record} />
          <ClinicalDataSection patient={record} />
          <EncounterHistorySection patient={record} />
        </div>
        <div className="space-y-5">
          <ClinicalHistoryTimeline patient={record} patientId={id} />
          <DocumentsSection patientId={id} />
          {userRole === 'ADMIN' && <AuditTrailSection patientId={id} />}
        </div>
      </div>

      <Modal open={editingProfile} onClose={() => setEditingProfile(false)} title="Edit patient information" description="Update official identity, contact, and institutional details." maxWidth="lg">
        <Box component="form" onSubmit={(event) => { event.preventDefault(); saveProfile.mutate(); }} sx={{ p: 3, display: 'flex', flexDirection: 'column', gap: 2.5 }}>
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)' } }}>
            <FormField required size="small" label="First name" value={profileForm.firstName} onChange={(e) => setProfileForm({ ...profileForm, firstName: e.target.value })} disabled={!canEdit('firstName', userRole)} />
            <FormField size="small" label="Middle name" value={profileForm.middleName} onChange={(e) => setProfileForm({ ...profileForm, middleName: e.target.value })} disabled={!canEdit('middleName', userRole)} />
            <FormField required size="small" label="Last name" value={profileForm.lastName} onChange={(e) => setProfileForm({ ...profileForm, lastName: e.target.value })} disabled={!canEdit('lastName', userRole)} />
            <FormField size="small" type="email" label="Institutional email" value={profileForm.email} onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })} disabled={!canEdit('email', userRole)} />
            <FormField size="small" label="Mobile number" value={profileForm.phone} onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })} disabled={!canEdit('phone', userRole)} />
            <FormField size="small" label="Landline number" value={profileForm.landline} onChange={(e) => setProfileForm({ ...profileForm, landline: e.target.value })} disabled={!canEdit('landline', userRole)} />
            <FormField size="small" label="Address" value={profileForm.address} onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })} disabled={!canEdit('address', userRole)} />
            <FormField select size="small" label="Sex" value={profileForm.sex} onChange={(e) => setProfileForm({ ...profileForm, sex: e.target.value })} disabled={!canEdit('sex', userRole)}>
              <MenuItem value="">Not recorded</MenuItem><MenuItem value="MALE">Male</MenuItem><MenuItem value="FEMALE">Female</MenuItem><MenuItem value="OTHER">Other</MenuItem><MenuItem value="PREFER_NOT_TO_SAY">Prefer not to say</MenuItem>
            </FormField>
            <FormField size="small" label={record.type === 'STUDENT' ? 'Student ID' : 'Employee ID'} value={profileForm.institutionalId} onChange={(e) => setProfileForm({ ...profileForm, institutionalId: e.target.value })} disabled={!canEdit('institutionalId', userRole)} />
            <FormField size="small" label={record.type === 'STUDENT' ? 'Program' : 'Department'} value={profileForm.programDepartment} onChange={(e) => setProfileForm({ ...profileForm, programDepartment: e.target.value })} disabled={!canEdit('programDepartment', userRole)} />
            {record.type === 'STUDENT' && <FormField size="small" type="number" label="Year level" value={profileForm.yearLevel} onChange={(e) => setProfileForm({ ...profileForm, yearLevel: e.target.value })} disabled={!canEdit('yearLevel', userRole)} />}
          </Box>
          {saveProfile.isError && <Alert severity="error">Unable to save the patient information. Check the values and try again.</Alert>}
          <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1 }}>
            <Button type="button" variant="outlined" onClick={() => setEditingProfile(false)}>Cancel</Button>
            <Button loading={saveProfile.isPending}><Save className="h-4 w-4" />Save changes</Button>
          </Box>
        </Box>
      </Modal>

      <Modal open={editingHealthRecord} onClose={() => setEditingHealthRecord(false)} title="Clinical examination results" description="Add physical-examination and laboratory entries. Personal history is completed by the patient." maxWidth="xl" fullScreen={true}>
        <RecordEditor patientId={id} initial={record.healthRecord || null} onClose={() => setEditingHealthRecord(false)} selfService={false} sex={record.sex || null} userRole={userRole} />
      </Modal>
    </div>
  );
}
