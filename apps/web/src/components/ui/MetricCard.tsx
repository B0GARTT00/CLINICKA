import { ArrowRight, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { ReactNode } from 'react';

export function MetricCard({ label, value, icon: Icon, tone = 'bg-emerald-50 text-emerald-700', to, accent = 'bg-emerald-500/70', variant = 'dashboard' }: {
  label: string;
  value: ReactNode;
  icon: LucideIcon;
  tone?: string;
  to?: string;
  accent?: string;
  variant?: 'dashboard' | 'report';
}) {
  if (variant === 'report') return <article className="rounded-2xl border border-slate-200/80 bg-white shadow-[0_10px_35px_rgba(15,54,64,0.055)] p-5">
    <span className={`grid h-11 w-11 place-items-center rounded-xl ${tone}`}><Icon className="h-5 w-5" /></span>
    <p className="mt-5 text-3xl font-bold text-slate-950">{value}</p>
    <p className="mt-2 text-sm font-semibold text-slate-600">{label}</p>
  </article>;
  const content = <>
    {!to && <div className={`absolute inset-x-0 top-0 h-1 ${accent}`} />}
    <div className="flex items-start justify-between">
      <span className={`grid h-10 w-10 place-items-center ${to ? 'rounded-xl' : 'rounded-[13px]'} ${tone}`}>
        <Icon className={to ? 'h-5 w-5' : 'h-[18px] w-[18px]'} />
      </span>
      <ArrowRight className={to ? 'h-4 w-4 text-slate-300' : 'mt-1 h-4 w-4 text-slate-200 transition group-hover:translate-x-0.5 group-hover:text-emerald-600'} />
    </div>
    <p className={to ? 'mt-4 text-3xl font-semibold text-slate-950' : 'mt-5 text-[30px] font-semibold leading-none tracking-[-0.04em] text-slate-950'}>{value}</p>
    <p className={to ? 'mt-2 text-[11px] font-bold uppercase tracking-[.12em] text-slate-500' : 'mt-2.5 text-[10px] font-bold uppercase tracking-[0.13em] text-slate-400'}>{label}</p>
  </>;
  return to
    ? <Link to={to} className="rounded-[20px] border border-slate-200/70 bg-white p-5 shadow-[0_10px_28px_rgba(15,54,64,.045)] transition hover:-translate-y-0.5">{content}</Link>
    : <article className="group relative overflow-hidden rounded-[20px] border border-slate-200/70 bg-white p-5 shadow-[0_10px_28px_rgba(15,54,64,0.045)] transition duration-200 hover:-translate-y-1 hover:shadow-[0_18px_38px_rgba(15,54,64,0.1)]">{content}</article>;
}
