import { StatusLabel } from '../components/ui/StatusChip';
import { EmptyState } from '../components/ui/States';
import { MetricCard } from '../components/ui/MetricCard';
import { TimelineEntry } from '../components/ui/TimelineEntry';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Activity, AlertTriangle, ArrowRight, CalendarDays, ClipboardCheck, Clock3, FileCheck, Megaphone, MessageSquare, Package, Plus, Search, ShieldCheck, Stethoscope, UserCheck, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getActiveVisits, getAnnouncements, getAppointments, getClearances, getConversations, getMedicines, getPatients, getReportsSummary, getScreenings, getTodayAppointments } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { canAccessPath } from '../auth/authorization';
import { DentistDashboard } from './DentistDashboard';

const surface = 'rounded-[22px] border border-slate-200/70 bg-white shadow-[0_14px_40px_rgba(15,54,64,0.06)]';

function patientName(record: { patient: { firstName: string; lastName: string } }) {
  return `${record.patient.firstName} ${record.patient.lastName}`;
}

export function DashboardPage() {
  const auth = useAuth();
  if (auth.user?.roles.includes('ADMINISTRATOR')) return <AdminDashboard />;
  if (auth.user?.roles.includes('CLINIC_NURSE')) return <NurseDashboard />;
  if (auth.user?.roles.includes('DENTIST')) return <DentistDashboard userId={auth.user.id} />;
  if (auth.user?.roles.includes('DOCTOR')) return <DoctorDashboard />;
  return <ClinicDashboard />;
}

function NurseDashboard() {
  const [search, setSearch] = useState('');
  const todayAppointments = useQuery({ queryKey: ['nurse-dashboard', 'appointments'], queryFn: getTodayAppointments, refetchInterval: 30_000 });
  const visits = useQuery({ queryKey: ['nurse-dashboard', 'visits'], queryFn: getActiveVisits, refetchInterval: 30_000 });
  const clearances = useQuery({ queryKey: ['nurse-dashboard', 'clearances'], queryFn: getClearances, refetchInterval: 60_000 });
  const screenings = useQuery({ queryKey: ['nurse-dashboard', 'screenings'], queryFn: getScreenings, refetchInterval: 60_000 });
  const medicines = useQuery({ queryKey: ['nurse-dashboard', 'medicines'], queryFn: getMedicines, refetchInterval: 60_000 });
  const conversations = useQuery({ queryKey: ['nurse-dashboard', 'messages'], queryFn: getConversations, refetchInterval: 30_000 });
  const patients = useQuery({ queryKey: ['nurse-dashboard', 'patient-search', search], queryFn: () => getPatients(search, 1, 5), enabled: search.trim().length >= 2 });
  const checkedIn = todayAppointments.data?.filter((item) => item.status === 'CHECKED_IN') ?? [];
  const pendingConsultations = visits.data?.filter((visit) => visit.status === 'OPEN') ?? [];
  const pendingClearances = clearances.data?.filter((item) => ['PENDING', 'INCOMPLETE', 'FOR_REVIEW'].includes(item.status)) ?? [];
  const lowStock = medicines.data?.filter((item) => item.lowStock) ?? [];
  const unread = conversations.data?.filter((conversation) => conversation.status === 'OPEN').length ?? 0;
  const activities = [
    ...(todayAppointments.data ?? []).map((item) => ({ id: `appointment-${item.id}`, at: item.scheduledAt, label: `${patientName(item)} appointment`, detail: item.status, to: '/appointments' })),
    ...(visits.data ?? []).map((item) => ({ id: `visit-${item.id}`, at: item.visitDate, label: `${patientName(item)} clinic visit`, detail: item.status, to: `/clinic/visits/${item.id}` })),
  ].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime()).slice(0, 6);
  const cards = [
    { label: "Today's appointments", value: todayAppointments.data?.length ?? 0, icon: CalendarDays, to: '/appointments', tone: 'bg-blue-50 text-blue-700' },
    { label: 'Checked in', value: checkedIn.length, icon: UserCheck, to: '/appointments', tone: 'bg-emerald-50 text-emerald-700' },
    { label: 'Pending consultations', value: pendingConsultations.length, icon: Stethoscope, to: '/clinic/visits', tone: 'bg-amber-50 text-amber-700' },
    { label: 'Pending clearances', value: pendingClearances.length, icon: ShieldCheck, to: '/clearances', tone: 'bg-cyan-50 text-cyan-700' },
    { label: 'Low-stock alerts', value: lowStock.length, icon: AlertTriangle, to: '/inventory/medicines', tone: 'bg-rose-50 text-rose-700' },
    { label: 'Unread messages', value: unread, icon: MessageSquare, to: '/messages', tone: 'bg-violet-50 text-violet-700' },
  ];

  return <div className="space-y-6 pb-6">
    <header className="rounded-[26px] border border-emerald-900/20 bg-[linear-gradient(120deg,#043d31,#087d6b)] px-6 py-8 text-white shadow-[0_22px_55px_rgba(6,78,59,0.2)] sm:px-9">
      <p className="text-[11px] font-bold uppercase tracking-[.2em] text-emerald-100">Nurse workspace</p><h1 className="mt-2 text-3xl font-semibold tracking-[-.04em]">Today’s clinical handoff</h1><p className="mt-2 text-sm text-emerald-50/80">Check arrivals, move visits forward, and clear the work needing nursing attention.</p>
      <div className="relative mt-5 max-w-xl"><Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" /><input aria-label="Quick patient search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Quick patient search by name or patient number" className="h-10 w-full rounded-xl border-0 bg-white pl-10 pr-3 text-sm text-slate-900 outline-none ring-2 ring-white/10" />{search.trim().length >= 2 && <div className="absolute z-10 mt-1 w-full rounded-xl bg-white p-1 text-slate-800 shadow-xl">{patients.data?.length ? patients.data.map((patient) => <Link key={patient.id} to={`/patients/${patient.id}`} className="block rounded-lg px-3 py-2 text-sm hover:bg-emerald-50"><b>{patient.firstName} {patient.lastName}</b><span className="ml-2 text-xs text-slate-500">{patient.patientNumber}</span></Link>) : <p className="px-3 py-2 text-sm text-slate-500">No matching patients.</p>}</div>}</div>
    </header>
    <section aria-label="Nursing workload" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{cards.map((card) => <MetricCard key={card.label} {...card} />)}</section>
    <section className="grid gap-5 xl:grid-cols-2">
      <NurseList title="Today’s appointments" to="/appointments" items={(todayAppointments.data ?? []).slice(0, 5).map((item) => ({ title: patientName(item), detail: `${item.purpose} · ${new Date(item.scheduledAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`, status: item.status }))} empty="No appointments scheduled today." />
      <NurseList title="Checked-in patients" to="/clinic/visits" items={checkedIn.map((item) => ({ title: patientName(item), detail: item.purpose, status: item.visits?.[0]?.status ?? 'OPEN', visitId: item.visits?.[0]?.id }))} empty="No patients have checked in." />
      <NurseList title="Pending consultations" to="/clinic/visits" items={pendingConsultations.map((item) => ({ title: patientName(item), detail: item.chiefComplaint || 'Clinical record is open', status: item.status, visitId: item.id }))} empty="No consultations are waiting." />
      <NurseList title="Pending clearances" to="/clearances" items={pendingClearances.slice(0, 5).map((item) => ({ title: `${item.patient.firstName} ${item.patient.lastName}`, detail: item.type.replaceAll('_', ' '), status: item.status }))} empty="No clearance requests are waiting." />
      <NurseList title="Screening work" to="/screenings" items={(screenings.data ?? []).slice(0, 5).map((item) => ({ title: `${item.patient.firstName} ${item.patient.lastName}`, detail: `${item.screeningType} · ${new Date(item.screenedAt).toLocaleDateString()}`, status: item.result }))} empty="No screening records to review." />
      <NurseList title="Unread messages" to="/messages" items={(conversations.data ?? []).filter((item) => item.status === 'OPEN').slice(0, 5).map((item) => ({ title: item.subject, detail: `${item.patient.firstName} ${item.patient.lastName}`, status: item.status }))} empty="No open messages." />
    </section>
    <section className="grid gap-5 xl:grid-cols-[1.2fr_.8fr]">
      <article className={surface}><div className="border-b border-slate-100 p-5"><p className="text-[10px] font-bold uppercase tracking-[.16em] text-emerald-700">Patient activity</p><h2 className="mt-1 text-lg font-semibold">Recent activity</h2></div>{activities.length ? activities.map((activity) => <TimelineEntry key={activity.id} to={activity.to} date={activity.at} title={activity.label} detail={activity.detail} />) : <EmptyState icon={Activity} title="No recent activity" description="Today’s patient activity will appear here." />}</article>
      <aside className="space-y-5"><NurseList title="Low-stock alerts" to="/inventory/medicines" items={lowStock.slice(0, 4).map((item) => ({ title: item.name, detail: `${item.stock} ${item.unit} available`, status: item.stockState }))} empty="All medicines are above their reorder levels." /><article className={`${surface} p-5`}><p className="text-[10px] font-bold uppercase tracking-[.16em] text-emerald-700">Quick actions</p><div className="mt-4 grid grid-cols-2 gap-2"><Link to="/appointments" className="rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">Check in patient</Link><Link to="/clinic/visits" className="rounded-xl bg-slate-50 p-3 text-sm font-semibold text-slate-700">Open visit</Link><Link to="/screenings" className="rounded-xl bg-slate-50 p-3 text-sm font-semibold text-slate-700">Record screening</Link><Link to="/requirements/submissions" className="rounded-xl bg-slate-50 p-3 text-sm font-semibold text-slate-700">Review evidence</Link></div></article></aside>
    </section>
  </div>;
}

function NurseList({ title, to, items, empty }: { title: string; to: string; empty: string; items: { title: string; detail: string; status: string; visitId?: string }[] }) {
  return <article className={surface}><div className="flex items-center justify-between border-b border-slate-100 p-5"><h2 className="text-lg font-semibold text-slate-900">{title}</h2><Link to={to} className="text-xs font-semibold text-emerald-700">View all</Link></div>{items.length ? <div>{items.map((item, index) => <Link key={`${item.title}-${index}`} to={item.visitId ? `/clinic/visits/${item.visitId}` : to} className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3 last:border-0 hover:bg-slate-50"><div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-800">{item.title}</p><p className="truncate text-xs text-slate-500">{item.detail}</p></div><StatusLabel state={item.status} className="shrink-0 text-[10px] font-bold uppercase text-emerald-700" /></Link>)}</div> : <EmptyState icon={ClipboardCheck} title="All clear" description={empty} />}</article>;
}

function DoctorDashboard() {
  const links = [
      { to: '/patients', title: 'Authorized patients', detail: 'Review patient records and medical history.' },
      { to: '/appointments', title: 'Appointments', detail: 'Review assigned clinic appointments.' },
      { to: '/certificates', title: 'Certificates', detail: 'Review clinical certificates and immunization information.' },
      { to: '/messages', title: 'Messages', detail: 'Communicate securely with clinic staff and patients.' },
    ];
  return <div className="space-y-6"><header><p className="text-sm font-semibold text-emerald-700">Clinical workspace</p><h1 className="mt-2 text-3xl font-bold text-slate-950">Doctor dashboard</h1><p className="mt-2 text-slate-600">Access only the patient and clinical tools assigned to your role.</p></header><div className="grid gap-4 sm:grid-cols-2">{links.map((item) => <Link key={item.to} to={item.to} className={surface + ' p-6'}><h2 className="font-bold text-slate-900">{item.title}</h2><p className="mt-2 text-sm text-slate-600">{item.detail}</p></Link>)}</div></div>;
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
  const announcements = useQuery({ queryKey: ['announcements', 'inbox'], queryFn: () => getAnnouncements(), enabled: canManageAnnouncements });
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
      {metrics.map((metric, index) => <MetricCard key={metric.label} {...metric} value={summary.isLoading ? '—' : metric.value} accent={index === 4 ? 'bg-rose-400' : undefined} />)}
    </section>

    <section className="grid gap-5 xl:grid-cols-[1.2fr_.85fr]">
      <article className={surface}>
        <div className="flex items-start justify-between border-b border-slate-100 p-6"><div><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-700">Schedule</p><h2 className="mt-1.5 text-[19px] font-semibold tracking-[-0.02em] text-slate-950">Next appointments</h2><p className="mt-1 text-[13px] text-slate-500">Upcoming clinic schedule.</p></div><Link to="/appointments" className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[12px] font-semibold text-emerald-700 hover:bg-emerald-50">View all <ArrowRight className="h-4 w-4" /></Link></div>
        {upcoming.length ? <div className="space-y-2.5 p-4">{upcoming.map((appointment) => <div key={appointment.id} className="rounded-2xl border border-slate-100 bg-slate-50/55 px-4 py-3.5 transition hover:border-emerald-100 hover:bg-emerald-50/30"><div className="flex items-start gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-[13px] bg-blue-50 text-blue-700"><CalendarDays className="h-4 w-4" /></span><div className="min-w-0 flex-1"><p className="truncate text-[14px] font-semibold text-slate-900">{patientName(appointment)}</p><p className="mt-0.5 truncate text-[12px] text-slate-500">{appointment.purpose}</p><p className="mt-2 flex items-center gap-1.5 text-[12px] font-medium text-slate-600"><Clock3 className="h-3.5 w-3.5 text-emerald-600" />{new Date(appointment.scheduledAt).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</p></div></div></div>)}</div> : <EmptyState icon={CalendarDays} title="Schedule is open" description="No upcoming appointments." />}
      </article>

      <aside className="space-y-5">
        <article className={`${surface} p-6`}><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-700">Priority queue</p><h2 className="mt-1.5 text-[19px] font-semibold tracking-[-0.02em] text-slate-950">Needs attention</h2><div className="mt-5 space-y-2.5"><Link to="/clearances" className="group flex items-center gap-3 rounded-2xl border border-emerald-100 bg-emerald-50/60 p-4 transition hover:border-emerald-200 hover:bg-emerald-50"><span className="grid h-9 w-9 place-items-center rounded-xl bg-white text-emerald-700 shadow-sm"><FileCheck className="h-4 w-4" /></span><div><p className="text-[13px] font-semibold text-slate-800">Clearance requests</p><p className="mt-0.5 text-[12px] text-slate-500">{(summary.data?.pendingRequirements ?? 0) + (summary.data?.clearancesForReview ?? 0)} evidence and clearance reviews</p></div><ArrowRight className="ml-auto h-4 w-4 text-slate-400 transition group-hover:translate-x-0.5" /></Link><Link to="/inventory/medicines" className="group flex items-center gap-3 rounded-2xl border border-rose-100 bg-rose-50/60 p-4 transition hover:border-rose-200 hover:bg-rose-50"><span className="grid h-9 w-9 place-items-center rounded-xl bg-white text-rose-600 shadow-sm"><Package className="h-4 w-4" /></span><div><p className="text-[13px] font-semibold text-slate-800">Medicine stock</p><p className="mt-0.5 text-[12px] text-slate-500">{stockAlerts} alerts</p></div><ArrowRight className="ml-auto h-4 w-4 text-slate-400 transition group-hover:translate-x-0.5" /></Link></div></article>
        <article className={`${surface} p-6`}><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-700">Quick access</p><h2 className="mt-1.5 text-[19px] font-semibold tracking-[-0.02em] text-slate-950">Common tasks</h2><div className="mt-5 grid grid-cols-2 gap-2.5"><Link to="/patients" className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4 text-[12px] font-semibold text-slate-700 transition hover:border-emerald-200 hover:bg-emerald-50 hover:text-emerald-800"><Users className="h-5 w-5 text-emerald-700" /> Patients</Link><Link to="/appointments" className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4 text-[12px] font-semibold text-slate-700 transition hover:border-emerald-200 hover:bg-emerald-50 hover:text-emerald-800"><Plus className="h-5 w-5 text-emerald-700" /> Book appointment</Link></div></article>
      </aside>
    </section>

    {latestAnnouncement && <section className={`${surface} flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:px-6`}><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700"><Megaphone className="h-5 w-5" /></span><div className="min-w-0 flex-1"><p className="text-[12px] font-bold uppercase tracking-wider text-emerald-700">Latest announcement</p><h2 className="mt-1 truncate text-[15px] font-bold text-slate-900">{latestAnnouncement.title}</h2><p className="mt-1 line-clamp-1 text-[13px] text-slate-500">{latestAnnouncement.body}</p></div><Link to="/announcements" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-emerald-700">Read updates <ArrowRight className="h-4 w-4" /></Link></section>}
  </div>;
}
