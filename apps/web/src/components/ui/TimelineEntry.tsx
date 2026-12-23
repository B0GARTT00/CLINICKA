import { Box, Chip, Divider, Paper, Typography } from '@mui/material';
import { Link } from 'react-router-dom';

export function TimelineEntry({ date, title, detail, category, to }: {
  date: string;
  title: string;
  detail?: string | null;
  category?: string;
  to?: string;
}) {
  const timestamp = new Date(date);
  if (to) return <Link to={to} className="flex items-center justify-between border-b border-slate-100 px-5 py-3 last:border-0 hover:bg-slate-50">
    <div><p className="text-sm font-semibold text-slate-800">{title}</p><p className="text-xs text-slate-500">{timestamp.toLocaleString()}</p></div>
    {detail && <span className="text-xs font-semibold text-emerald-700">{detail}</span>}
  </Link>;
  return <Paper variant="outlined" sx={{ p: 1.5, display: 'flex', gap: 2 }}>
    <Box sx={{ minWidth: 92 }}>
      <Typography variant="caption" color="text.secondary">{timestamp.toLocaleDateString()}</Typography>
      <Typography variant="caption" sx={{ display: 'block' }} color="text.secondary">{timestamp.toLocaleTimeString()}</Typography>
    </Box>
    <Divider orientation="vertical" flexItem />
    <Box sx={{ minWidth: 0 }}>
      {category && <Chip size="small" variant="outlined" label={category} sx={{ mb: 0.5 }} />}
      <Typography variant="body2" sx={{ fontWeight: 700 }}>{title}</Typography>
      {detail && <Typography variant="caption" color="text.secondary">{detail}</Typography>}
    </Box>
  </Paper>;
}
