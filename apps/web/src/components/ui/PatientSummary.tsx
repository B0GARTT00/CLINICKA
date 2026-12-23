import Box from '@mui/material/Box';
import Typography, { type TypographyProps } from '@mui/material/Typography';
import type { ReactNode } from 'react';

export type PatientIdentity = {
  firstName: string;
  lastName: string;
  patientNumber: string;
};

export function patientDisplayName(patient: Pick<PatientIdentity, 'firstName' | 'lastName'>) {
  return `${patient.firstName} ${patient.lastName}`;
}

export function PatientSummary({ patient, detail, children, nameVariant = 'body2', detailVariant = 'caption' }: {
  patient: PatientIdentity;
  detail?: ReactNode;
  children?: ReactNode;
  nameVariant?: TypographyProps['variant'];
  detailVariant?: TypographyProps['variant'];
}) {
  return <Box>
    <Typography variant={nameVariant} sx={nameVariant === 'h6' ? undefined : { fontWeight: 700 }}>{patientDisplayName(patient)}</Typography>
    <Typography variant={detailVariant} color="text.secondary">
      {patient.patientNumber}{detail != null && <> · {detail}</>}
    </Typography>
    {children}
  </Box>;
}
