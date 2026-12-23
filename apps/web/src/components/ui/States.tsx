import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import Snackbar from '@mui/material/Snackbar';
import Typography from '@mui/material/Typography';
import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Button } from './button';
import { describeRequestError } from '../../services/request-errors';

export function LoadingState({ label = 'Loading records...' }: { label?: string }) { return <Box role="status" aria-live="polite" sx={{ minHeight: 160, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 1.25, color: 'text.secondary' }}><CircularProgress size={20} aria-hidden="true" /> <Typography variant="body2">{label}</Typography></Box>; }
export function EmptyState({ title, description, action, icon: Icon, inline = false }: {
  title: string; description?: string; action?: ReactNode; icon?: LucideIcon; inline?: boolean;
}) {
  if (inline) return <Typography sx={{ p: 2.5 }} variant="body2" color="text.secondary">{title}</Typography>;
  if (Icon) return <div className="flex min-h-[180px] flex-col items-center justify-center px-6 text-center">
    <span className="grid h-11 w-11 place-items-center rounded-xl bg-slate-100 text-slate-400"><Icon className="h-5 w-5" /></span>
    <p className="mt-3 text-[14px] font-bold text-slate-800">{title}</p>
    {description && <p className="mt-1 text-[13px] text-slate-500">{description}</p>}
    {action}
  </div>;
  return <Box sx={{ minHeight: 160, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', px: 3, py: 3, textAlign: 'center' }}>
    <Typography variant="body2" sx={{ fontWeight: 700 }}>{title}</Typography>
    {description && <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, maxWidth: 420 }}>{description}</Typography>}
    {action && <Box sx={{ mt: 2 }}>{action}</Box>}
  </Box>;
}
export function ErrorState({ error, message = 'Unable to load records.', onRetry, retrying = false }: { error?: unknown; message?: string; onRetry?: () => void; retrying?: boolean }) {
  const feedback = describeRequestError(error, message);
  return <Box sx={{ minHeight: 160, display: 'grid', placeItems: 'center', px: 3 }}>
    <Alert severity="error" variant="outlined" action={onRetry && feedback.retryable
      ? <Button variant="secondary" loading={retrying} onClick={onRetry}>Retry</Button> : undefined}>
      {feedback.message}
    </Alert>
  </Box>;
}

export function QueryFeedback({ query, loadingLabel, errorMessage, className }: {
  query: { isLoading: boolean; isError: boolean; error: unknown; isFetching: boolean; refetch: () => unknown };
  loadingLabel?: string;
  errorMessage?: string;
  className?: string;
}) {
  if (!query.isLoading && !query.isError) return null;
  const feedback = query.isLoading
    ? <LoadingState label={loadingLabel} />
    : <ErrorState error={query.error} message={errorMessage} onRetry={() => void query.refetch()} retrying={query.isFetching} />;
  return className ? <div className={className}>{feedback}</div> : feedback;
}

export function MutationFeedback({ open, message, severity = 'success', onClose }: { open: boolean; message: string; severity?: 'success' | 'error' | 'info' | 'warning'; onClose: () => void }) {
  return <Snackbar open={open} autoHideDuration={5000} onClose={onClose} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}><Alert severity={severity} variant="filled" onClose={onClose} role={severity === 'error' ? 'alert' : 'status'} sx={{ width: '100%' }}>{message}</Alert></Snackbar>;
}
