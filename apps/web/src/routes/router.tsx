import { createBrowserRouter, Navigate } from 'react-router-dom';
import { AuthLayout } from '../layouts/AuthLayout';
import { AppLayout } from '../layouts/AppLayout';
import { DashboardPage } from '../pages/DashboardPage';
import { ReportsPage } from '../pages/ClinicReportsPage';
import { AppointmentsPage } from '../pages/AppointmentsPage';
import { RequirementsPage } from '../pages/RequirementsPage';
import { ClearancesPage } from '../pages/ClearancesPage';
import { VaccinationHistoryPage } from '../pages/VaccinationHistoryPage';
import { ScreeningsPage } from '../pages/ScreeningsPage';
import { InventoryPage } from '../pages/InventoryPage';
import { InventoryTransactionsPage } from '../pages/InventoryTransactionsPage';
import { CertificatesPage } from '../pages/CertificatesPage';
import { MyCertificatesPage } from '../pages/MyCertificatesPage';
import { EmergenciesPage } from '../pages/EmergenciesPage';
import { DispensingPage } from '../pages/DispensingPage';
import { AnnouncementsPage } from '../pages/AnnouncementsPage';
import { NotificationsPage } from '../pages/NotificationsPage';
import { MessagesPage } from '../pages/MessagesPage';
import { AdminUsersPage } from '../pages/AdminUsersPage';
import { AcademicYearsPage } from '../pages/AcademicYearsPage';
import { SettingsPage } from '../pages/SettingsPage';
import { AuditLogsPage } from '../pages/AuditLogsPage';
import { AdminRolesPage } from '../pages/AdminRolesPage';
import { LoginPage } from '../pages/LoginPage';
import { VerifyEmailPage } from '../pages/VerifyEmailPage';
import { ForgotPasswordPage, ResetPasswordPage } from '../pages/AccountRecoveryPage';
import { PatientsPage } from '../pages/PatientsPage';
import { PatientProfilePage } from '../pages/PatientProfilePage';
import { DentalRecordsPage } from '../pages/DentalRecordsPage';
import { MyProfilePage } from '../pages/MyProfilePage';
import { UserSettingsPage } from '../pages/UserSettingsPage';
import { ClinicianTicketsPage } from '../pages/ClinicianTicketsPage';
import { ClinicVisitPage } from '../pages/ClinicVisitPage';
import { ClinicVisitsPage } from '../pages/ClinicVisitsPage';
import { RedeemClinicianTicketPage } from '../pages/RedeemClinicianTicketPage';
import { CompleteClinicianInvitationPage } from '../pages/CompleteClinicianInvitationPage';
import { ProtectedRoute } from './ProtectedRoute';
import { AuthorizedRoute } from './AuthorizedRoute';
import { HeartHandshake, ShieldCheck, UsersRound } from 'lucide-react';

export const router = createBrowserRouter([
  { path: '/', element: <Navigate to="/dashboard" replace /> },
  { path: '/login', element: (
    <AuthLayout
      align="right"
      className="max-w-[545px]"
      branding={
        <div className="flex items-center gap-5">
          <img src="/clinova-emblem.png" alt="CLINICKA emblem" width="92" height="92" className="h-[86px] w-[86px] object-contain" />
          <img src="/clinicka-wordmark.png" alt="CLINICKA" width="320" height="106" className="h-[52px] w-auto object-contain" />
        </div>
      }
      marketing={
        <div>
          <p className="text-[13px] font-semibold uppercase tracking-[0.3em] text-cyan-50/90">Brokenshire College</p>
          <h1 className="mt-4 text-[44px] font-bold leading-[1.08] tracking-[-0.03em]">Care that keeps<br />your community well.</h1>
          <p className="mt-4 max-w-[470px] text-[18px] leading-7 text-cyan-50/80">Secure, connected campus healthcare for the Brokenshire College community.</p>
          <div className="mt-8 flex items-center gap-5">
            <div className="flex items-center gap-2.5"><ShieldCheck className="h-7 w-7 text-cyan-200" /><span><b className="block text-[13px]">Secure</b><small className="text-[11px] text-cyan-50/65">Role-based access</small></span></div>
            <span className="h-10 w-px bg-white/25" />
            <div className="flex items-center gap-2.5"><UsersRound className="h-7 w-7 text-cyan-200" /><span><b className="block text-[13px]">Connected</b><small className="text-[11px] text-cyan-50/65">For our community</small></span></div>
            <span className="h-10 w-px bg-white/25" />
            <div className="flex items-center gap-2.5"><HeartHandshake className="h-7 w-7 text-cyan-200" /><span><b className="block text-[13px]">Healthier</b><small className="text-[11px] text-cyan-50/65">A brighter tomorrow</small></span></div>
          </div>
        </div>
      }
    >
      <LoginPage />
    </AuthLayout>
  ) },
  { path: '/verify-email', element: <AuthLayout className="max-w-[460px]"><VerifyEmailPage /></AuthLayout> },
  { path: '/forgot-password', element: <AuthLayout className="max-w-[460px]"><ForgotPasswordPage /></AuthLayout> },
  { path: '/reset-password', element: <AuthLayout className="max-w-[460px]"><ResetPasswordPage /></AuthLayout> },
  { path: '/clinician/redeem', element: <AuthLayout className="max-w-[560px]"><RedeemClinicianTicketPage /></AuthLayout> },
  { path: '/clinician/complete', element: <AuthLayout className="max-w-[560px]"><CompleteClinicianInvitationPage /></AuthLayout> },
  {
    element: <ProtectedRoute />,
    children: [
      {
        element: <AppLayout />,
        children: [
          {
            element: <AuthorizedRoute />,
            children: [
              { path: '/dashboard', element: <DashboardPage /> },
              { path: '/patients', element: <PatientsPage /> },
              { path: '/patients/:id', element: <PatientProfilePage /> },
              { path: '/my-profile', element: <MyProfilePage /> },
              { path: '/settings', element: <UserSettingsPage /> },
              { path: '/clinic/clinician-tickets', element: <ClinicianTicketsPage /> },
              { path: '/appointments', element: <AppointmentsPage /> },
              { path: '/clinic/visits', element: <ClinicVisitsPage /> },
              { path: '/clinic/visits/:id', element: <ClinicVisitPage /> },
              { path: '/requirements/configuration', element: <RequirementsPage /> },
              { path: '/requirements', element: <Navigate to="/clearances" replace /> },
              { path: '/requirements/submissions', element: <Navigate to="/clearances" replace /> },
              { path: '/clearances', element: <ClearancesPage /> },
              { path: '/inventory', element: <Navigate to="/inventory/medicines" replace /> },
              { path: '/inventory/medicines', element: <InventoryPage /> },
              { path: '/inventory/transactions', element: <InventoryTransactionsPage /> },
              { path: '/inventory/dispensing', element: <DispensingPage /> },
              { path: '/emergencies', element: <EmergenciesPage /> },
              { path: '/certificates', element: <CertificatesPage /> },
              { path: '/my-certificates', element: <MyCertificatesPage /> },
              { path: '/vaccinations', element: <VaccinationHistoryPage /> },
              { path: '/screenings', element: <ScreeningsPage /> },
              { path: '/dental-records', element: <DentalRecordsPage /> },
              { path: '/reports', element: <ReportsPage /> },
              { path: '/notifications', element: <NotificationsPage /> },
              { path: '/messages', element: <MessagesPage /> },
              { path: '/messages/:id', element: <MessagesPage /> },
              { path: '/announcements', element: <AnnouncementsPage /> },
              { path: '/admin/users', element: <AdminUsersPage /> },
              { path: '/admin/roles', element: <AdminRolesPage /> },
              { path: '/admin/academic-years', element: <AcademicYearsPage /> },
              { path: '/admin/audit-logs', element: <AuditLogsPage /> },
              { path: '/admin/settings', element: <SettingsPage /> },
            ],
          },
        ],
      },
    ],
  },
]);
