import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Box, Typography } from '@mui/material';
import { FileCheck2, Printer } from 'lucide-react';
import { getMyCertificates, type MedicalCertificate } from '../services/api';
import { CertificatePreviewActions, CertificatePrintView } from './CertificatesPage';
import { certificateDisplayState, certificateExpiryLabel } from './certificate-utils';
import { PageHeader } from '../components/ui/PageHeader';
import { Card } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Modal } from '../components/ui/Modal';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/States';
import { RecordCard } from '../components/ui/RecordCard';
import { StatusChip } from '../components/ui/StatusChip';

export function MyCertificatesPage() {
  const certificates = useQuery({ queryKey: ['my-certificates'], queryFn: getMyCertificates });
  const [preview, setPreview] = useState<MedicalCertificate | null>(null);
  if (certificates.isLoading) return <LoadingState label="Loading your certificates..." />;
  if (certificates.isError) return <ErrorState error={certificates.error} message="Unable to load your certificates." onRetry={() => void certificates.refetch()} retrying={certificates.isFetching} />;
  return <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
    <PageHeader eyebrow="My health documents" title="My certificates" description="View, download, and print medical or dental certificates issued to your patient account." />
    <Card title="Issued certificates" description="Only certificates sent to your linked patient record appear here, including revoked or corrected copies.">
      {certificates.data?.length ? certificates.data.map((certificate) => {
        const state = certificateDisplayState(certificate);
        return <RecordCard key={certificate.id} icon={<FileCheck2 size={19} />} stackedOnMobile
          action={<Button variant="secondary" onClick={() => setPreview(certificate)}><Printer className="h-4 w-4" />View / print</Button>}>
          <Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
              <Typography variant="body2" sx={{ fontWeight: 700 }}>{certificate.type.replaceAll('_', ' ')}</Typography>
              <StatusChip state={state} />
            </Box>
            <Typography variant="caption" color="text.secondary">
              {certificate.certificateNumber} · Issued {new Date(certificate.issuedAt).toLocaleDateString()} · {certificateExpiryLabel(certificate)}
              {certificate.issuedBy?.displayName ? ` · ${certificate.issuedBy.displayName}` : ''}
            </Typography>
            {state === 'REVOKED' && <Typography variant="caption" color="error" sx={{ display: 'block' }}>This certificate was revoked{certificate.revokedReason ? `: ${certificate.revokedReason}` : '.'} Contact the clinic if you need a replacement.</Typography>}
            {state === 'CORRECTED' && <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>This certificate was superseded by a later correction.</Typography>}
            {state === 'EXPIRED' && <Typography variant="caption" color="error" sx={{ display: 'block' }}>This certificate is past its validity date.</Typography>}
          </Box>
        </RecordCard>;
      }) : <EmptyState inline title="No certificates have been issued to your account." />}
    </Card>
    <Modal open={Boolean(preview)} onClose={() => setPreview(null)} title="Certificate preview" maxWidth="xl">{preview && <><CertificatePrintView certificate={preview} /><CertificatePreviewActions certificate={preview} /></>}</Modal>
  </Box>;
}
