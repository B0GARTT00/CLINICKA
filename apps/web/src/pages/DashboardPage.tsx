import { useQuery } from '@tanstack/react-query';
import { Activity, AlertTriangle, ArrowRight, CalendarDays, ClipboardCheck, Clock3, FileCheck, Megaphone, Package, Plus, Search, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getAnnouncements, getAppointments, getMedicines, getReportsSummary } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { canAccessPath } from '../auth/authorization';

const surface = 'rounded-[22px] border border-slate-200/70 bg-white shadow-[0_14px_40px_rgba(15,54,64,0.06)]';

function patientName(record: { patient: { firstName: string; lastName: string } }) {
  return `${record.patient.firstName} ${record.patient.lastName}`;
}

function EmptyState({ icon: Icon, title, detail }: { icon: typeof Activity; title: string; detail: string }) {
  return <div className="flex min-h-[180px] flex-col items-center justify-center px-6 text-center"><span className="grid h-11 w-11 place-items-center rounded-xl bg-slate-100 text-slate-400"><Icon className="h-5 w-5" /></span><p className="mt-3 text-[14px] font-bold text-slate-800">{title}</p><p className="mt-1 text-[13px] text-slate-500">{detail}</p></div>;
}

export function DashboardPage() {
  const auth = useAuth();
  if (auth.user?.roles.includes('ADMINISTRATOR')) return <AdminDashboard />;
  if (auth.user?.roles.includes('DOCTOR')) return <ClinicianDashboard role="Doctor" />;
  if (auth.user?.roles.includes('DENTIST')) return <ClinicianDashboard role="Dentist" />;
  return <ClinicDashboard />;
}

function ClinicianDashboard({ role }: { role: 'Doctor' | 'Dentist' }) {
  const links = role === 'Doctor'
    ? [
      { to: '/patients', title: 'Authorized patients', detail: 'Review patient records and medical history.' },
      { to: '/appointments', title: 'Appointments', detail: 'Review assigned clinic appointments.' },
      { to: '/certificates', title: 'Certificates', detail: 'Review clinical certificates and immunization information.' },
      { to: '/messages', title: 'Messages', detail: 'Communicate securely with clinic staff and patients.' },
    ]
    : [
      { to: '/patients', title: 'Authorized patients', detail: 'Review patient records available to dental care.' },
      { to: '/dental-records', title: 'Dental records', detail: 'Record and review dental consultations and findings.' },
      { to: '/messages', title: 'Messages', detail: 'Communicate securely with clinic staff and patients.' },
    ];
  return <div className="space-y-6"><header><p className="text-sm font-semibold text-emerald-700">Clinical workspace</p><h1 className="mt-2 text-3xl font-bold text-slate-950">{role} dashboard</h1><p className="mt-2 text-slate-600">Access only the patient and clinical tools assigned to your role.</p></header><div className="grid gap-4 sm:grid-cols-2">{links.map((item) => <Link key={item.to} to={item.to} className={surface + ' p-6'}><h2 className="font-bold text-slate-900">{item.title}</h2><p className="mt-2 text-sm text-slate-600">{item.detail}</p></Link>)}</div></div>;
}

function AdminDashboard() {
  const links = [
    { to: '/admin/users', title: 'User accounts', detail: 'Manage account access and status.' },
    { to: '/admin/roles', title: 'Roles & permissions', detail: 'Review system access roles.' },
    { to: '/admin/academic-years', title: 'Academic years', detail: 'Configure academic periods.' },
    { to: '/admin/audit-logs', title: 'Audit logs', detail: 'Review system activity without clinical content.' },
    { to: '/admin/settings', title: 'Settings', detail: 'Manage system configuration.' },
    { to: '/announcements', title: 'Announcements', detail: 'Publish campus notices.' },
  ];
  return <div className="space-y-6"><header><p className="text-sm font-semibold text-emerald-700">System administration</p><h1 className="mt-2 text-3xl font-bold text-slate-950">Administrator dashboard</h1><p className="mt-2 text-slate-600">Manage accounts, access, and system configuration.</p></header><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{links.map((item) => <Link key={item.to} to={item.to} className={surface + ' p-6'}><h2 className="font-bold text-slate-900">{item.title}</h2><p className="mt-2 text-sm text-slate-600">{item.detail}</p></Link>)}</div></div>;
}

function ClinicDashboard() {
  const auth = useAuth();
  const canManageAnnouncements = Boolean(auth.user && canAccessPath('/announcements', auth.user.roles));
  const summary = useQuery({ queryKey: ['reports-summary'], queryFn: getReportsSummary });
  const appointments = useQuery({ queryKey: ['dashboard-appointments'], queryFn: () => getAppointments() });
  const inventory = useQuery({ queryKey: ['dashboard-inventory'], queryFn: getMedicines });
  const announcements = useQuery({ queryKey: ['dashboard-announcements'], queryFn: getAnnouncements, enabled: canManageAnnouncements });
  const upcoming = appointments.data?.slice(0, 4) ?? [];
  const stockAlerts = inventory.data?.filter((medicine) => medicine.lowStock).length ?? 0;
  const latestAnnouncement = announcements.data?.[0];
  const today = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  const metrics = [
    { label: 'Patients', value: summary.data?.patients ?? 0, icon: Users, tone: 'bg-emerald-50 text-emerald-700' },
    { label: "Today's visits", value: summary.data?.visitsToday ?? 0, icon: Activity, tone: 'bg-teal-50 text-teal-700' },
    { label: 'Appointments', value: summary.data?.appointmentsUpcoming ?? 0, icon: CalendarDays, tone: 'bg-blue-50 text-blue-700' },
    { label: 'For review', value: (summary.data?.pendingRequirements ?? 0) + (summary.data?.clearancesForReview ?? 0), icon: ClipboardCheck, tone: 'bg-cyan-50 text-cyan-700' },
    { label: 'Low-stock medicines', value: stockAlerts, icon: AlertTriangle, tone: 'bg-rose-50 text-rose-700' },
  ];

  return <div className="space-y-7 pb-6">
    <header className="relative isolate overflow-hidden rounded-[26px] border border-emerald-900/20 bg-[radial-gradient(circle_at_88%_15%,rgba(55,211,174,0.28),transparent_30%),linear-gradient(120deg,#043d31_0%,#075f4d_54%,#087d6b_100%)] px-6 py-8 text-white shadow-[0_22px_55px_rgba(6,78,59,0.2)] sm:px-9 sm:py-9">
      <div className="pointer-events-none absolute -right-20 -top-28 h-80 w-80 rounded-full border-[48px] border-white/[0.055]" />
      <div className="pointer-events-none absolute -bottom-28 right-40 h-64 w-64 rounded-full bg-emerald-300/[0.06] blur-3xl" />
      <div className="relative flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.08] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-100"><span className="h-1.5 w-1.5 rounded-full bg-emerald-300 shadow-[0_0_0_4px_rgba(110,231,183,0.12)]" /> Clinic workspace</div>
          <h1 className="mt-4 text-[32px] font-semibold tracking-[-0.045em] text-white sm:text-[40px]">Good day, team</h1>
          <p className="mt-2 text-[14px] text-emerald-50/75">{today} <span className="mx-1.5 text-emerald-200/50">·</span> Here’s what needs attention today.</p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link to="/patients" className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 text-[13px] font-semibold text-white transition hover:bg-white/20">
            <Search className="h-4 w-4" /> Find patient
          </Link>
          <Link to="/appointments" className="inline-flex h-10 items-center gap-2 rounded-xl bg-white px-4 text-[13px] font-semibold text-emerald-800 shadow-sm transition hover:bg-emerald-50">
            <CalendarDays className="h-4 w-4" /> Appointments
          </Link>
        </div>
      </div>
    </header>

    <section aria-label="Today's clinic summary" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
      {metrics.map((metric, index) => <article key={metric.label} className="group relative overflow-hidden rounded-[20px] border border-slate-200/70 bg-white p-5 shadow-[0_10px_28px_rgba(15,54,64,0.045)] transition duration-200 hover:-translate-y-1 hover:shadow-[0_18px_38px_rgba(15,54,64,0.1)]">
        <div className={`absolute inset-x-0 top-0 h-1 ${index === 4 ? 'bg-rose-400' : 'bg-emerald-500/70'}`} />
        <div className="flex items-start justify-between"><span className={`grid h-10 w-10 place-items-center rounded-[13px] ${metric.tone}`}><metric.icon className="h-[18px] w-[18px]" /></span><ArrowRight className="mt-1 h-4 w-4 text-slate-200 transition group-hover:translate-x-0.5 group-hover:text-emerald-600" /></div>
        <p className="mt-5 text-[30px] font-semibold leading-none tracking-[-0.04em] text-slate-950">{summary.isLoading ? '—' : metric.value}</p>
        <p className="mt-2.5 text-[10px] font-bold uppercase tracking-[0.13em] text-slate-400">{metric.label}</p>
      </article>)}
    </section>

    <section className="grid gap-5 xl:grid-cols-[1.2fr_.85fr]">
      <article className={surface}>
        <div className="flex items-start justify-between border-b border-slate-100 p-6"><div><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-700">Schedule</p><h2 className="mt-1.5 text-[19px] font-semibold tracking-[-0.02em] text-slate-950">Next appointments</h2><p className="mt-1 text-[13px] text-slate-500">Upcoming clinic schedule.</p></div><Link to="/appointments" className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[12px] font-semibold text-emerald-700 hover:bg-emerald-50">View all <ArrowRight className="h-4 w-4" /></Link></div>
        {upcoming.length ? <div className="space-y-2.5 p-4">{upcoming.map((appointment) => <div key={appointment.id} className="rounded-2xl border border-slate-100 bg-slate-50/55 px-4 py-3.5 transition hover:border-emerald-100 hover:bg-emerald-50/30"><div className="flex items-start gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-[13px] bg-blue-50 text-blue-700"><CalendarDays className="h-4 w-4" /></span><div className="min-w-0 flex-1"><p className="truncate text-[14px] font-semibold text-slate-900">{patientName(appointment)}</p><p className="mt-0.5 truncate text-[12px] text-slate-500">{appointment.purpose}</p><p className="mt-2 flex items-center gap-1.5 text-[12px] font-medium text-slate-600"><Clock3 className="h-3.5 w-3.5 text-emerald-600" />{new Date(appointment.scheduledAt).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</p></div></div></div>)}</div> : <EmptyState icon={CalendarDays} title="Schedule is open" detail="No upcoming appointments." />}
      </article>

      <aside className="space-y-5">
        <article className={`${surface} p-6`}><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-700">Priority queue</p><h2 className="mt-1.5 text-[19px] font-semibold tracking-[-0.02em] text-slate-950">Needs attention</h2><div className="mt-5 space-y-2.5"><Link to="/clearances" className="group flex items-center gap-3 rounded-2xl border border-emerald-100 bg-emerald-50/60 p-4 transition hover:border-emerald-200 hover:bg-emerald-50"><span className="grid h-9 w-9 place-items-center rounded-xl bg-white text-emerald-700 shadow-sm"><FileCheck className="h-4 w-4" /></span><div><p className="text-[13px] font-semibold text-slate-800">Clearance requests</p><p className="mt-0.5 text-[12px] text-slate-500">{(summary.data?.pendingRequirements ?? 0) + (summary.data?.clearancesForReview ?? 0)} evidence and clearance reviews</p></div><ArrowRight className="ml-auto h-4 w-4 text-slate-400 transition group-hover:translate-x-0.5" /></Link><Link to="/inventory/medicines" className="group flex items-center gap-3 rounded-2xl border border-rose-100 bg-rose-50/60 p-4 transition hover:border-rose-200 hover:bg-rose-50"><span className="grid h-9 w-9 place-items-center rounded-xl bg-white text-rose-600 shadow-sm"><Package className="h-4 w-4" /></span><div><p className="text-[13px] font-semibold text-slate-800">Medicine stock</p><p className="mt-0.5 text-[12px] text-slate-500">{stockAlerts} alerts</p></div><ArrowRight className="ml-auto h-4 w-4 text-slate-400 transition group-hover:translate-x-0.5" /></Link></div></article>
        <article className={`${surface} p-6`}><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-700">Quick access</p><h2 className="mt-1.5 text-[19px] font-semibold tracking-[-0.02em] text-slate-950">Common tasks</h2><div className="mt-5 grid grid-cols-2 gap-2.5"><Link to="/patients" className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4 text-[12px] font-semibold text-slate-700 transition hover:border-emerald-200 hover:bg-emerald-50 hover:text-emerald-800"><Users className="h-5 w-5 text-emerald-700" /> Patients</Link><Link to="/appointments" className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4 text-[12px] font-semibold text-slate-700 transition hover:border-emerald-200 hover:bg-emerald-50 hover:text-emerald-800"><Plus className="h-5 w-5 text-emerald-700" /> Book appointment</Link></div></article>
      </aside>
    </section>

    {latestAnnouncement && <section className={`${surface} flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:px-6`}><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700"><Megaphone className="h-5 w-5" /></span><div className="min-w-0 flex-1"><p className="text-[12px] font-bold uppercase tracking-wider text-emerald-700">Latest announcement</p><h2 className="mt-1 truncate text-[15px] font-bold text-slate-900">{latestAnnouncement.title}</h2><p className="mt-1 line-clamp-1 text-[13px] text-slate-500">{latestAnnouncement.body}</p></div><Link to="/announcements" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-emerald-700">Read updates <ArrowRight className="h-4 w-4" /></Link></section>}
  </div>;
}
