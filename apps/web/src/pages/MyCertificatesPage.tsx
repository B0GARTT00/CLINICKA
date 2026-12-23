import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Box, Typography } from '@mui/material';
import { FileCheck2, Printer } from 'lucide-react';
import { getMyCertificates, type MedicalCertificate } from '../services/api';
import { CertificatePrintView } from './CertificatesPage';
import { PageHeader } from '../components/ui/PageHeader';
import { Card } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Modal } from '../components/ui/Modal';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/States';
import { RecordCard } from '../components/ui/RecordCard';

export function MyCertificatesPage() {
  const certificates = useQuery({ queryKey: ['my-certificates'], queryFn: getMyCertificates });
  const [preview, setPreview] = useState<MedicalCertificate | null>(null);
  if (certificates.isLoading) return <LoadingState label="Loading your certificates..." />;
  if (certificates.isError) return <ErrorState error={certificates.error} message="Unable to load your certificates." onRetry={() => void certificates.refetch()} retrying={certificates.isFetching} />;
  return <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
    <PageHeader eyebrow="My health documents" title="My certificates" description="View and print medical or dental certificates issued to your patient account." />
    <Card title="Issued certificates" description="Only certificates belonging to your linked patient record appear here.">
      {certificates.data?.length ? certificates.data.map((certificate) => <RecordCard key={certificate.id} icon={<FileCheck2 size={19} />}
        action={<Button variant="secondary" onClick={() => setPreview(certificate)}><Printer className="h-4 w-4" />View / print</Button>}>
        <Box><Typography variant="body2" sx={{ fontWeight: 700 }}>{certificate.type.replaceAll('_', ' ')}</Typography><Typography variant="caption" color="text.secondary">{certificate.certificateNumber} · Issued {new Date(certificate.issuedAt).toLocaleDateString()}</Typography></Box>
      </RecordCard>) : <EmptyState inline title="No certificates have been issued to your account." />}
    </Card>
    <Modal open={Boolean(preview)} onClose={() => setPreview(null)} title="Certificate preview" maxWidth="xl">{preview && <><CertificatePrintView certificate={preview} /><div className="flex justify-end border-t border-medical-100 p-4 print:hidden"><Button onClick={() => window.print()}><Printer className="h-4 w-4" />Print certificate</Button></div></>}</Modal>
  </Box>;
}
