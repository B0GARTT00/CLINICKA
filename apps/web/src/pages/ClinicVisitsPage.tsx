import { PatientSummary } from '../components/ui/PatientSummary';
import { RecordCard } from '../components/ui/RecordCard';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, ClipboardPlus } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { Card } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { ErrorState, LoadingState } from '../components/ui/States';
import { StatusChip } from '../components/ui/StatusChip';
import { getActiveVisits } from '../services/api';

export function ClinicVisitsPage() {
  const navigate = useNavigate();
  const visits = useQuery({ queryKey: ['active-visits'], queryFn: getActiveVisits, refetchInterval: 30_000 });

  if (visits.isLoading) return <LoadingState label="Loading active clinic visits..." />;
  if (visits.isError) return <ErrorState error={visits.error} message="Unable to load active clinic visits." onRetry={() => void visits.refetch()} retrying={visits.isFetching} />;

  return <Box sx={{ display: 'grid', gap: 3 }}>
    <Box>
      <Typography component="h1" variant="h4" sx={{ fontWeight: 750 }}>Clinic visits</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>Open an active clinical record to document vital signs, consultation, treatment, and follow-up.</Typography>
    </Box>
    <Card title="Active visits" description="Only open and in-consultation records are shown. This is not a queue.">
      {visits.data?.length ? <Box sx={{ display: 'grid' }}>
        {visits.data.map((visit) => <RecordCard key={visit.id} stackedOnMobile action={
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}><StatusChip state={visit.status} /><Button onClick={() => navigate(`/clinic/visits/${visit.id}`)}>Open record <ArrowRight size={16} /></Button></Box>
        }>
          <PatientSummary patient={visit.patient} nameVariant="body1" detailVariant="body2" detail={<>{visit.chiefComplaint || 'No chief complaint recorded'} · Started {new Date(visit.visitDate).toLocaleString()}</>} />
        </RecordCard>)}
      </Box> : <Box sx={{ p: 3 }}><Alert icon={<ClipboardPlus size={20} />} severity="info">No active clinic visits. Check in an approved appointment to open a clinical record.</Alert></Box>}
    </Card>
  </Box>;
}
