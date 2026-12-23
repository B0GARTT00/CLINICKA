import Box from '@mui/material/Box';
import type { ReactNode } from 'react';

/** A record row within a shared history card, with optional identity icon and action area. */
export function RecordCard({ children, icon, action, stackedOnMobile = false }: {
  children: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  stackedOnMobile?: boolean;
}) {
  return <Box sx={{
    px: 2.5, py: 2, borderBottom: 1, borderColor: 'divider', '&:last-child': { borderBottom: 0 },
    ...(action != null && {
      display: 'flex', justifyContent: 'space-between', gap: 2,
      alignItems: stackedOnMobile ? { xs: 'flex-start', sm: 'center' } : 'center',
      flexDirection: stackedOnMobile ? { xs: 'column', sm: 'row' } : 'row',
    }),
  }}>
    {icon != null ? <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>{icon}{children}</Box> : children}
    {action}
  </Box>;
}
