import { useQuery } from '@tanstack/react-query';
import { Box, Typography } from '@mui/material';
import { Link } from 'react-router-dom';
import type { ReactNode } from 'react';
import { Card } from '../components/ui/card';
import { PageHeader } from '../components/ui/PageHeader';
import { StatusChip } from '../components/ui/StatusChip';
import { EmptyState, QueryFeedback } from '../components/ui/States';
import { getDentistDashboard, type DentistDashboardSummary } from '../services/api';

const clinicDate = new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeZone: 'Asia/Manila' });
const clinicTime = new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila' });
const dateKey = (iso: string) => new Date(new Date(iso).getTime() + 8 * 3_600_000).toISOString().slice(0, 10);
const readable = (value: string) => value.toLowerCase().replaceAll('_', ' ');
const followUpLabels = { CERTIFICATE: 'Certificate follow-up', WAIVER: 'Treatment promised by waiver', TREATMENT: 'Treatment pending' };

function Panel({ title, description, empty, rows }: { title: string; description: string; empty: string; rows: ReactNode[] }) {
  return <Card title={title} description={description}>
    {rows.length ? <Box component="ul" sx={{ p: 0, m: 0, listStyle: 'none' }}>{rows}</Box>
      : <EmptyState inline title={empty} />}
  </Card>;
}

function PatientRow({ patient, label, status, children }: {
  patient: DentistDashboardSummary['appointments'][number]['patient'];
  label: string;
  status?: string;
  children?: ReactNode;
}) {
  return <Box component="li" sx={{ p: 2, borderBottom: 1, borderColor: 'divider', '&:last-child': { borderBottom: 0 } }}>
    <Box sx={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
      <Typography component={Link} to={`/patients/${patient.id}`} variant="subtitle2"
        sx={{ color: 'primary.main', textDecoration: 'underline', textUnderlineOffset: 3 }}>
        {patient.firstName} {patient.lastName}
      </Typography>
      {status && <StatusChip state={status} />}
    </Box>
    <Typography variant="caption" color="text.secondary">{patient.patientNumber} · {label}</Typography>
    {children && <Typography variant="body2" sx={{ mt: 0.5, overflowWrap: 'anywhere' }}>{children}</Typography>}
  </Box>;
}

export function DentistDashboard({ userId }: { userId: string }) {
  const query = useQuery({ queryKey: ['dentist-dashboard', userId], queryFn: getDentistDashboard, refetchInterval: 60_000 });
  const data = query.data;

  return <Box sx={{ display: 'grid', gap: 3 }}>
    <PageHeader title="Dentist dashboard" description="Review your appointments, dental findings, certificates, and patient follow-ups."
      action={<Link to="/dental-records">Open dental records</Link>} />
    <QueryFeedback query={query} loadingLabel="Loading dental dashboard..." errorMessage="Unable to refresh the dental dashboard." />
    {data && <Box sx={{ display: 'grid', alignItems: 'start', gap: 2.5, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'repeat(2, minmax(0, 1fr))' } }}>
      <Panel title="Dental appointments" description="Today and upcoming · Philippine time" empty="No active appointments assigned to you."
        rows={data.appointments.map((item) =>
          <PatientRow key={item.id} patient={item.patient} status={item.status}
            label={clinicTime.format(new Date(item.scheduledAt))}>{item.purpose}</PatientRow>)} />
      <Panel title="Patient follow-ups" description="Treatment needs from the latest dental exam and upcoming certificate follow-ups."
        empty="No dental follow-ups to display."
        rows={data.followUps.map((item) => {
          const due = item.dueAt ? clinicDate.format(new Date(item.dueAt)) : 'No date recorded';
          const overdue = item.dueAt && dateKey(item.dueAt) < data.today;
          return <PatientRow key={`${item.kind}-${item.id}`} patient={item.patient} label={followUpLabels[item.kind]}
            status={overdue ? 'OVERDUE' : undefined}>{due}</PatientRow>;
        })} />
      <Panel title="Dental records and findings" description="Recent dental examinations" empty="No dental examinations recorded."
        rows={data.records.map((item) => {
          const findings = [
            item.oralCondition && `${readable(item.oralCondition)} oral condition`,
            item.plaqueLevel && `${readable(item.plaqueLevel)} plaque`,
            item.hasGingivitis && 'Gingivitis', item.hasPeriodontitis && 'Periodontitis',
            item.needsOralProphylaxis && 'Needs oral prophylaxis',
            Boolean(item.fillingCount) && `${item.fillingCount} teeth for filling`,
            Boolean(item.extractionCount) && `${item.extractionCount} teeth for extraction`,
            item.recommendation && readable(item.recommendation),
          ].filter(Boolean);
          return <PatientRow key={item.id} patient={item.patient} label={clinicDate.format(new Date(item.examinedAt))}>
            {findings.join(' · ') || 'No findings recorded'}
          </PatientRow>;
        })} />
      <Panel title="Dental certificates" description="Recent dental certificates tied to your patients" empty="No dental certificates in your caseload."
        rows={data.certificates.map((item) => <PatientRow key={item.id} patient={item.patient}
          label={`${readable(item.type)} · ${clinicDate.format(new Date(item.issuedAt))}`}
          status={item.sentAt ? 'SENT' : 'ISSUED'}>{item.purpose}</PatientRow>)} />
    </Box>}
  </Box>;
}
