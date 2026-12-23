import { Box, Paper, type SxProps, type Theme } from '@mui/material';
import TextField from '@mui/material/TextField';
import type { FormEventHandler, ReactNode } from 'react';

export function PageFilters({ children, onSubmit, className, sx, outlined = false }: {
  children: ReactNode;
  onSubmit: FormEventHandler<HTMLFormElement>;
  className?: string;
  sx?: SxProps<Theme>;
  outlined?: boolean;
}) {
  const props = { onSubmit, className, sx, children };
  return outlined ? <Paper component="form" variant="outlined" {...props} /> : <Box component="form" {...props} />;
}

export function DateRangeFields({ from, to, onChange, required = false, invalid = false, helperText }: {
  from?: string;
  to?: string;
  onChange: (field: 'from' | 'to', value: string) => void;
  required?: boolean;
  invalid?: boolean;
  helperText?: string;
}) {
  return <>
    <TextField label="From" type="date" value={from ?? ''} required={required} onChange={(event) => onChange('from', event.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
    <TextField label="To" type="date" value={to ?? ''} required={required} error={invalid} helperText={helperText} onChange={(event) => onChange('to', event.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
  </>;
}
