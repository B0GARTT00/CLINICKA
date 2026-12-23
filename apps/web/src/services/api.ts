import axios from 'axios';
import type { ApiEnvelope, ApiHealth, AuthSession } from '@clinicka/types';
import { RequestError } from './request-errors';

export type Patient = {
  id: string;
  patientNumber: string;
  type: 'STUDENT' | 'FACULTY' | 'STAFF';
  firstName: string;
  middleName?: string | null;
  lastName: string;
  email?: string | null;
  phone?: string | null;
  landline?: string | null;
  address?: string | null;
  birthDate?: string | null;
  sex?: string | null;
  studentProfile?: { studentId: string; program: string; yearLevel?: number | null; section?: string | null } | null;
  employeeProfile?: { employeeId: string; department: string; position?: string | null } | null;
  user?: { id: string } | null;
  allergies?: { id: string; allergen: string; reaction?: string | null; severity?: string | null; notes?: string | null; isActive: boolean }[];
  conditions?: { id: string; name: string; diagnosedAt?: string | null; resolvedAt?: string | null; notes?: string | null; isActive: boolean }[];
  emergencyContacts?: { id: string; name: string; relationship: string; phone: string; address?: string | null }[];
  medicalHistories?: { id: string; summary: string; notes?: string | null; recordedAt: string; isActive: boolean }[];
  visits?: {
    id: string;
    visitDate: string;
    chiefComplaint?: string | null;
    status: string;
    notes?: string | null;
    clinician?: { id: string; displayName: string } | null;
    vitalSigns?: { id: string; temperatureC?: number | string | null; systolicBp?: number | null; diastolicBp?: number | null; pulseRate?: number | null; respiratoryRate?: number | null; oxygenSaturation?: number | null; heightCm?: number | string | null; weightKg?: number | string | null; recordedAt: string }[];
    consultations?: {
      id: string;
      createdAt: string;
      subjective?: string | null;
      objective?: string | null;
      assessment?: string | null;
      plan?: string | null;
      cues?: string | null;
      nursingDiagnosis?: string | null;
      nursingIntervention?: string | null;
      medicalDiagnosis?: string | null;
      medicalIntervention?: string | null;
      evaluation?: string | null;
      clinician?: { id: string; displayName: string } | null;
      diagnoses?: { id: string; code?: string | null; description: string; notes?: string | null; createdAt: string }[];
      treatments?: { id: string; description: string; notes?: string | null; createdAt: string }[];
      prescriptions?: {
        id: string;
        instructions?: string | null;
        createdAt: string;
        items: { id: string; medicineName: string; dosage: string; frequency: string; duration?: string | null; quantity?: number | null }[];
      }[];
    }[];
  }[];
  vaccinations?: { id: string; vaccineName: string; dose: string; doseNumber?: number | null; vaccineType?: string | null; receivedAt: string; nextDueAt?: string | null; sourceProvider?: string | null }[];
  screenings?: { id: string; screeningType: string; screenedAt: string; result: string; findings?: string | null; recommendations?: string | null }[];
  dentalRecords?: { id: string; examinedAt: string; oralCondition?: string | null; recommendation?: string | null; dentistName?: string | null }[];
  certificates?: { id: string; certificateNumber?: string; type: string; purpose: string; issuedAt: string; validUntil?: string | null; findings?: string | null; remarks?: string | null; recommendations?: string | null; fitnessStatus?: string | null; physicianName?: string | null; issuedBy?: { displayName: string } | null }[];
  clearances?: { id: string; type: string; status: string; createdAt: string; issuedAt?: string | null; academicYear?: { label: string } | null; semester?: { label: string } | null }[];
  healthRecord?: PatientHealthRecord | null;
  archiveStatus?: 'ACTIVE' | 'ARCHIVED';
  deletedAt?: string | null;
};

export type HealthAnswer = 'YES' | 'NO' | 'UNKNOWN' | 'NOT_ANSWERED';
export type HealthRecordChecklist = Record<string, { answer: HealthAnswer; present?: boolean; remarks?: string; relation?: string; details?: Record<string, string> }>;
export type DatedClinicalEntry = { id: string; recordedAt: string; recordedBy?: string; values: Record<string, string> };
export type PatientHealthRecord = {
  id: string;
  patientId: string;
  guardianName?: string | null;
  spouseName?: string | null;
  nationality?: string | null;
  doctorOfChoice?: string | null;
  doctorContact?: string | null;
  hospitalOfChoice?: string | null;
  hospitalContact?: string | null;
  presentHistory?: string | null;
  reviewOfSystems?: string | null;
  pastMedicalHistory?: HealthRecordChecklist | null;
  familyHistory?: HealthRecordChecklist | null;
  psychosocialHistory?: HealthRecordChecklist | null;
  obGyneHistory?: Record<string, unknown> | null;
  physicalExamination?: { entries?: DatedClinicalEntry[] } | Record<string, string> | null;
  laboratoryExaminations?: { entries?: DatedClinicalEntry[] } | Record<string, string> | null;
  formMetadata?: Record<string, unknown> | null;
  updatedAt: string;
};

export type PatientHealthRecordInput = Omit<PatientHealthRecord, 'id' | 'patientId' | 'updatedAt'>;

export async function updatePatientHealthRecord(patientId: string, data: PatientHealthRecordInput) {
  const payload: PatientHealthRecordInput = {
    guardianName: data.guardianName || '', spouseName: data.spouseName || '', nationality: data.nationality || '',
    doctorOfChoice: data.doctorOfChoice || '', hospitalOfChoice: data.hospitalOfChoice || '',
    doctorContact: data.doctorContact || '', hospitalContact: data.hospitalContact || '',
    presentHistory: data.presentHistory || '', reviewOfSystems: data.reviewOfSystems || '',
    pastMedicalHistory: data.pastMedicalHistory || {}, familyHistory: data.familyHistory || {},
    psychosocialHistory: data.psychosocialHistory || {}, obGyneHistory: data.obGyneHistory || {},
    physicalExamination: data.physicalExamination || {}, laboratoryExaminations: data.laboratoryExaminations || {},
    formMetadata: data.formMetadata || { formCode: 'FRM-HAW-03', digitalRevision: '2026-10-04' },
  };
  const response = await api.put<PatientHealthRecord>(`/patients/${patientId}/health-record`, payload);
  return response.data;
}

export async function updateMyPatientHealthRecord(data: PatientHealthRecordInput) {
  const payload: PatientHealthRecordInput = {
    ...data,
    formMetadata: data.formMetadata || { formFamily: 'PATIENT_HEALTH_RECORD', submittedBy: 'PATIENT', digitalRevision: '2026-10-06' },
  };
  const response = await api.put<PatientHealthRecord>('/patients/me/health-record', payload);
  return response.data;
}

const ACCESS_TOKEN_KEY = 'clinicka.accessToken';
const REFRESH_TOKEN_KEY = 'clinicka.refreshToken';
export const SESSION_CLEARED_EVENT = 'clinicka:session-cleared';
export const EMAIL_VERIFIED_EVENT_KEY = 'clinicka:email-verified';
export const SERVER_FORBIDDEN_EVENT = 'clinicka:server-forbidden';
const publicAuthPaths = new Set([
  '/auth/login', '/auth/signup', '/auth/verify-email', '/auth/resend-verification',
  '/auth/academic-catalog', '/auth/password-reset/request', '/auth/password-reset/complete',
  '/auth/clinician-tickets/redeem', '/auth/clinician-invitations/complete',
]);
let refreshInFlight: { token: string; promise: Promise<AuthSession> } | undefined;
let lastRotation: { previousAccess: string | null; access: string } | undefined;

function refreshOnce(token: string) {
  if (refreshInFlight?.token === token) return refreshInFlight.promise;
  const previousAccess = getAccessToken();
  const promise = refreshSession(token).then((session) => {
    // A logout or another sign-in may have replaced this session during refresh.
    if (getRefreshToken() === token) {
      setSession(session);
      lastRotation = { previousAccess, access: session.accessToken };
    }
    return session;
  }).finally(() => {
    if (refreshInFlight?.promise === promise) refreshInFlight = undefined;
  });
  refreshInFlight = { token, promise };
  return promise;
}

function expireSession(): never {
  clearSession('expired');
  throw new RequestError('SESSION_EXPIRED', 'Your session expired. Sign in again.');
}

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api/v1',
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  const token = getAccessToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const data = error.response?.data;
    if (data instanceof Blob && data.type.includes('json') && data.size <= 64 * 1024) {
      try { error.response.data = JSON.parse(await data.text()); } catch { /* Use the HTTP status if the body is unavailable. */ }
    }
    if (!originalRequest || publicAuthPaths.has(originalRequest.url?.split('?')[0])) throw error;
    if (error.response?.status === 403) {
      const code = error.response.data?.code;
      if (code === 'PERMISSION_DENIED' || code === 'TEMPORARY_ACCESS_EXPIRED') {
        window.dispatchEvent(new CustomEvent(SERVER_FORBIDDEN_EVENT, { detail: { error } }));
      }
      throw error;
    }
    if (error.response?.status !== 401) throw error;

    const accessToken = getAccessToken();
    const sentAuthorization = originalRequest.headers.Authorization;
    if (!accessToken && sentAuthorization) throw error;
    if (originalRequest._retry) {
      if (accessToken && sentAuthorization === `Bearer ${accessToken}`) expireSession();
      throw error;
    }
    // A concurrent request may already have refreshed this access token.
    if (accessToken && sentAuthorization && sentAuthorization !== `Bearer ${accessToken}`) {
      if (lastRotation?.access !== accessToken || sentAuthorization !== `Bearer ${lastRotation.previousAccess}`) throw error;
      originalRequest._retry = true;
      return api(originalRequest);
    }
    const refreshToken = getRefreshToken();
    if (!refreshToken) expireSession();

    let session: AuthSession;
    try {
      session = await refreshOnce(refreshToken);
    } catch (refreshError) {
      if (axios.isAxiosError(refreshError) && [401, 403].includes(refreshError.response?.status ?? 0)
        && getRefreshToken() === refreshToken) expireSession();
      throw refreshError;
    }
    if (getAccessToken() !== session.accessToken) throw error;
    originalRequest._retry = true;
    return api(originalRequest);
  },
);

export async function getHealth() {
  const response = await api.get<ApiEnvelope<ApiHealth>>('/health');
  return response.data.data ?? response.data;
}

export async function updateMyProfile(displayName: string) {
  const response = await api.patch<AuthSession['user']>('/auth/me', { displayName });
  localStorage.setItem('clinicka.user', JSON.stringify(response.data));
  return response.data;
}

export async function updateMyPatientProfile(data: { sex?: string }) {
  const response = await api.patch<Patient>('/patients/me/profile', data);
  return response.data;
}

export async function login(email: string, password: string) {
  const response = await api.post<AuthSession>('/auth/login', { email, password });
  setSession(response.data);
  return response.data;
}

export type SignupAffiliation = { studentId?: string; departmentId: string; programId?: string; yearLevel?: number; section?: string };

export async function signup(email: string, displayName: string, password: string, patientType: 'STUDENT', affiliation: SignupAffiliation, verificationSessionId?: string) {
  const response = await api.post<{ message: string; verificationUrl?: string }>('/auth/signup', { email, displayName, password, patientType, ...affiliation, verificationSessionId });
  return response.data;
}

export async function createClinicianInvitation(data: { displayName: string; email: string; role: 'DOCTOR' | 'DENTIST' }) {
  const response = await api.post<{ message: string; email: string; role: string }>('/auth/clinician-invitations', data);
  return response.data;
}

export async function completeClinicianInvitation(token: string, password: string) {
  const response = await api.post<AuthSession>('/auth/clinician-invitations/complete', { token, password });
  setSession(response.data);
  return response.data;
}

export async function createClinicianTicket(data: { clinicianName: string; clinicianEmail: string; role: 'DOCTOR' | 'DENTIST' }) {
  const response = await api.post<{ ticket: string; clinicianName: string; clinicianEmail: string; role: string; expiresAt: string }>('/users/clinician-tickets', data);
  return response.data;
}

export async function redeemClinicianTicket(data: { ticket: string; clinicianEmail: string; password: string }) {
  const response = await api.post<AuthSession>('/auth/clinician-tickets/redeem', data);
  setSession(response.data);
  return response.data;
}

export type AcademicDepartment = { id: string; name: string; programs: { id: string; name: string; departmentId: string }[] };

export async function getAcademicCatalog() {
  const response = await api.get<AcademicDepartment[]>('/auth/academic-catalog');
  return response.data;
}

export async function requestPasswordReset(email: string) {
  const response = await api.post<{ message: string }>('/auth/password-reset/request', { email });
  return response.data;
}

export async function completePasswordReset(token: string, password: string) {
  const response = await api.post<{ message: string }>('/auth/password-reset/complete', { token, password });
  return response.data;
}

export async function resendVerification(email: string) {
  const response = await api.post<{ message: string }>('/auth/resend-verification', { email });
  return response.data;
}

export async function refreshSession(refreshToken: string) {
  const response = await axios.post<AuthSession>(
    `${api.defaults.baseURL}/auth/refresh`,
    { refreshToken },
    { withCredentials: true },
  );
  return response.data;
}

export async function logout() {
  const refreshToken = getRefreshToken();
  if (refreshToken) {
    await api.post('/auth/logout', { refreshToken }).catch(() => undefined);
  }
  clearSession();
}

export async function getCurrentUser() {
  const response = await api.get<AuthSession['user']>('/auth/me');
  return response.data;
}

export async function getPatients(search?: string, page = 1, limit = 20, type?: Patient['type'], lifecycle: 'ACTIVE' | 'ARCHIVED' | 'ALL' = 'ACTIVE') {
  const response = await api.get<Patient[]>('/patients', { params: { search, page, limit, type, lifecycle } });
  return response.data;
}

export async function getPatient(id: string) {
  const response = await api.get<Patient>(`/patients/${id}`);
  return response.data;
}

export async function getMyPatientProfile() {
  const response = await api.get<Patient>('/patients/me');
  return response.data;
}

export type PatientInput = {
  type: Patient['type'];
  firstName: string;
  lastName: string;
  middleName?: string;
  suffix?: string;
  email?: string;
  phone?: string;
  landline?: string;
  address?: string;
  sex?: string;
  program?: string;
  department?: string;
  yearLevel?: number;
  studentId?: string;
  employeeId?: string;
};

export async function createPatient(data: PatientInput) {
  const response = await api.post<Patient>('/patients', data);
  return response.data;
}

export async function updatePatient(id: string, data: Partial<PatientInput>) {
  const response = await api.patch<Patient>(`/patients/${id}`, data);
  return response.data;
}

export type PatientDocument = {
  id: string;
  filename: string;
  mimeType: string;
  storageKey: string;
  sizeBytes: number;
  isPrivate: boolean;
  createdById?: string | null;
  createdAt: string;
  expiresAt?: string | null;
  createdBy?: { displayName: string; email: string } | null;
};

export async function getPatientDocuments(patientId: string) {
  const response = await api.get<PatientDocument[]>(`/patients/${patientId}/documents`);
  return response.data;
}

async function readPrivateUpload(file: File) {
  if (!['application/pdf', 'image/png', 'image/jpeg'].includes(file.type)) {
    throw new RequestError('FILE_UPLOAD_REJECTED', 'This file type is unsupported.');
  }
  if (file.size === 0 || file.size > 5 * 1024 * 1024) {
    throw new RequestError('FILE_UPLOAD_REJECTED', 'The file is empty or exceeds the upload limit.');
  }
  const contentBase64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
    reader.onerror = () => reject(new RequestError('FILE_UPLOAD_REJECTED', 'The selected file could not be read.'));
    reader.readAsDataURL(file);
  });
  return { filename: file.name, mimeType: file.type, contentBase64 };
}

export async function uploadPatientDocument(patientId: string, file: File, expiresAt?: string) {
  return (await api.post<PatientDocument>(`/patients/${patientId}/documents`, { ...await readPrivateUpload(file), expiresAt: expiresAt || undefined })).data;
}

export async function deletePrivateDocument(id: string) { return (await api.delete(`/documents/${id}`)).data; }

export async function previewPrivateDocument(id: string, filename: string) {
  const response = await api.get<Blob>(`/documents/${id}/content`, { responseType: 'blob' });
  const url = URL.createObjectURL(response.data);
  const preview = window.open(url, '_blank', 'noopener,noreferrer');
  if (!preview) URL.revokeObjectURL(url);
  else window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  void filename;
}

export type ClinicVisit = {
  id: string;
  patientId: string;
  visitDate: string;
  chiefComplaint?: string | null;
  notes?: string | null;
  cancellationReason?: string | null;
  status: 'OPEN' | 'IN_CONSULTATION' | 'COMPLETED' | 'CANCELLED';
  appointmentId?: string | null;
  appointment?: Pick<Appointment, 'id' | 'scheduledAt' | 'purpose' | 'status'> | null;
  patient: Pick<Patient, 'id' | 'patientNumber' | 'firstName' | 'lastName'>;
  vitalSigns?: { id: string; temperatureC?: number | string | null; systolicBp?: number | null; diastolicBp?: number | null; pulseRate?: number | null; respiratoryRate?: number | null; oxygenSaturation?: number | null; heightCm?: number | string | null; weightKg?: number | string | null; recordedAt?: string }[];
  consultations?: { id: string; createdAt?: string; subjective?: string | null; objective?: string | null; assessment?: string | null; plan?: string | null; diagnoses?: { id: string; description: string }[]; treatments?: { id: string; description: string }[]; prescriptions?: { id: string; instructions?: string | null; items: { id: string; medicineName: string; dosage: string; frequency: string; duration?: string | null }[] }[] }[];
};

export async function getActiveVisits() {
  const response = await api.get<ClinicVisit[]>('/clinic-visits/active');
  return response.data;
}

export async function getClinicVisit(id: string) {
  const response = await api.get<ClinicVisit>(`/clinic-visits/${id}`);
  return response.data;
}

export async function createVisit(data: { patientId: string; chiefComplaint: string; notes?: string }) {
  const response = await api.post<ClinicVisit>('/clinic-visits', data);
  return response.data;
}

export async function recordVitalSigns(id: string, data: Record<string, number>) {
  const response = await api.post(`/clinic-visits/${id}/vital-signs`, data);
  return response.data;
}

export async function updateVisitStatus(id: string, status: ClinicVisit['status'], cancellationReason?: string) {
  const response = await api.patch<ClinicVisit>(`/clinic-visits/${id}/status`, { status, cancellationReason });
  return response.data;
}

export async function createConsultation(id: string, data: {
  cues?: string;
  nursingDiagnosis?: string;
  nursingIntervention?: string;
  medicalDiagnosis?: string;
  medicalIntervention?: string;
  evaluation?: string;
  subjective?: string;
  objective?: string;
  assessment?: string;
  plan?: string;
  diagnoses?: { description: string }[];
  treatments?: { description: string }[];
  prescriptionInstructions?: string;
  prescriptionItems?: { medicineName: string; dosage: string; frequency: string; duration?: string }[];
}) {
  const response = await api.post(`/clinic-visits/${id}/consultation`, data);
  return response.data;
}

export type Appointment = {
  id: string;
  scheduledAt: string;
  durationMins: number;
  purpose: string;
  status: 'PENDING' | 'APPROVED' | 'CONFIRMED' | 'CHECKED_IN' | 'RESCHEDULED' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';
  assignedTo?: { id: string; displayName: string } | null;
  patient: Pick<Patient, 'patientNumber' | 'firstName' | 'lastName'>;
  visits?: Pick<ClinicVisit, 'id' | 'visitDate' | 'status' | 'cancellationReason'>[];
};

export async function getAppointments(params?: { from: string; to: string; includeHistory?: boolean }) {
  const response = await api.get<Appointment[]>('/appointments', { params });
  return response.data;
}

export async function getTodayAppointments() {
  const response = await api.get<Appointment[]>('/appointments/today');
  return response.data;
}

export async function createAppointment(data: { assignedToId: string; patientId: string; scheduledAt: string; purpose: string; durationMins?: number; notes?: string }) {
  const response = await api.post<Appointment>('/appointments', data);
  return response.data;
}

export async function updateAppointmentStatus(id: string, status: Appointment['status']) {
  const response = await api.patch<Appointment>(`/appointments/${id}/status`, { status });
  return response.data;
}

export type AppointmentCheckIn = {
  appointment: { id: string; status: Appointment['status'] };
  visit: { id: string };
  previousStatus: Appointment['status'];
  timestamp: string;
};

export async function checkInAppointment(id: string) {
  const response = await api.post<AppointmentCheckIn>(`/appointments/${id}/check-in`);
  return response.data;
}

export async function openAppointmentVisit(id: string) {
  const response = await api.post<AppointmentCheckIn>(`/appointments/${id}/visit`);
  return response.data;
}

export async function cancelAppointment(id: string, reason?: string) {
  return (await api.post(`/appointments/${id}/cancel`, { reason })).data;
}

export async function markAppointmentNoShow(id: string) {
  return (await api.post(`/appointments/${id}/no-show`)).data;
}

export type HealthRequirement = {
  id: string;
  name: string;
  description?: string | null;
  applicableTo: string;
  deadline?: string | null;
  departmentIds?: string[] | null;
  programIds?: string[] | null;
  yearLevels?: number[] | null;
  academicYearId?: string;
  semesterId?: string | null;
  _count?: { submissions: number };
};

export type RequirementSubmission = {
  id: string;
  status: 'NOT_SUBMITTED' | 'SUBMITTED' | 'UNDER_REVIEW' | 'VERIFIED' | 'REJECTED' | 'EXPIRED';
  submittedAt: string;
  notes?: string | null;
  document?: { id: string; filename: string; mimeType: string; sizeBytes: number; isPrivate: boolean } | null;
  reviewer?: { displayName: string } | null;
  requirement: Pick<HealthRequirement, 'name'> & { id?: string };
  patient: Pick<Patient, 'patientNumber' | 'firstName' | 'lastName'>;
};

export async function getRequirements() {
  const response = await api.get<HealthRequirement[]>('/requirements');
  return response.data;
}

export async function createRequirement(data: {
  name: string; description?: string; applicableTo: string; academicYearId: string; semesterId?: string;
  deadline?: string; departmentIds?: string[]; programIds?: string[]; yearLevels?: number[];
}) {
  const response = await api.post<HealthRequirement>('/requirements', data);
  return response.data;
}

export async function updateRequirement(id: string, data: Partial<{
  name: string; description: string; applicableTo: string; academicYearId: string; semesterId: string | null;
  deadline: string | null; departmentIds: string[]; programIds: string[]; yearLevels: number[];
}>) {
  return (await api.patch<HealthRequirement>(`/requirements/${id}`, data)).data;
}

export async function getRequirementSubmissions() {
  const response = await api.get<RequirementSubmission[]>('/evidence/submissions');
  return response.data;
}

export type RequirementSubmissionHistory = { from: string | null; to: string; actorId: string; timestamp: string; notes?: string };
export async function getRequirementSubmissionHistory(id: string) {
  return (await api.get<RequirementSubmissionHistory[]>(`/evidence/submissions/${id}/history`)).data;
}

export async function reviewRequirementSubmission(id: string, status: 'VERIFIED' | 'REJECTED', notes?: string) {
  const response = await api.post<RequirementSubmission>(`/evidence/submissions/${id}/review`, { status, notes });
  return response.data;
}

export async function submitRequirementEvidence(requirementId: string, file: File, expiresAt?: string) {
  const response = await api.post<RequirementSubmission>('/evidence/submissions', {
    requirementId,
    ...await readPrivateUpload(file),
    expiresAt: expiresAt || undefined,
  });
  return response.data;
}

export async function downloadRequirementEvidence(id: string, filename: string) {
  const blob = await getRequirementEvidenceBlob(id);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export async function getRequirementEvidenceBlob(id: string) {
  const response = await api.get<Blob>(`/evidence/submissions/${id}/document`, { responseType: 'blob' });
  return response.data;
}

export type Clearance = {
  id: string;
  type: string;
  status: 'PENDING' | 'INCOMPLETE' | 'FOR_REVIEW' | 'CLEARED' | 'REJECTED' | 'EXPIRED';
  remarks?: string | null;
  patient: Pick<Patient, 'patientNumber' | 'firstName' | 'lastName' | 'type'> & { submissions?: RequirementSubmission[] };
  academicYear: { label: string };
  semester?: { name: string } | null;
  createdAt?: string;
};

export async function getClearances() {
  const response = await api.get<Clearance[]>('/clearances');
  return response.data;
}

export async function getMyClearances() {
  const response = await api.get<Clearance[]>('/clearances/mine');
  return response.data;
}

export type ClearanceEligibility = {
  eligible: boolean;
  evaluatedAt: string;
  academicYear: { id: string; name: string };
  semester: { id: string; name: string } | null;
  ineligibilityReasons: { requirementId: string; requirementName: string; code: 'NOT_SUBMITTED' | 'NOT_VERIFIED' | 'EXPIRED' | 'WRONG_PERIOD'; detail: string; currentStatus?: string; expiresAt?: string | null }[];
  applicableRequirements: { id: string; name: string; description?: string | null; deadline?: string | null; satisfied: boolean; status: string | null; reasonCode?: string; reason?: string }[];
};

export async function checkClearanceEligibility(patientId: string, academicYearId?: string, semesterId?: string) {
  const response = await api.get<ClearanceEligibility>(`/clearances/eligibility/${patientId}`, { params: { academicYearId, semesterId } });
  return response.data;
}

export async function checkMyClearanceEligibility() {
  const response = await api.get<ClearanceEligibility>('/clearances/eligibility/me');
  return response.data;
}

export async function archivePatient(id: string) {
  const response = await api.post<Patient>(`/patients/${id}/archive`);
  return response.data;
}

export async function restorePatient(id: string) {
  const response = await api.post<Patient>(`/patients/${id}/restore`);
  return response.data;
}

export async function createClearance(data: { patientId: string; type: string }) {
  const response = await api.post<Clearance>('/clearances', data);
  return response.data;
}

export async function requestClearance(type: string) {
  const response = await api.post<Clearance>('/clearances/request', { type });
  return response.data;
}

export async function submitClearanceDraft(id: string) {
  const response = await api.post<Clearance>(`/clearances/${id}/submit`);
  return response.data;
}

export async function archiveClearance(id: string) {
  const response = await api.post<Clearance>(`/clearances/${id}/archive`);
  return response.data;
}

export async function reviewClearance(id: string, status: 'CLEARED' | 'REJECTED', remarks?: string) {
  const response = await api.post<Clearance>(`/clearances/${id}/review`, { status, remarks });
  return response.data;
}

export type VaccinationRecord = { id: string; vaccineName: string; dose: string; doseNumber?: number | null; vaccineType?: string | null; receivedAt: string; nextDueAt?: string | null; sourceProvider?: string | null; patient: Pick<Patient, 'patientNumber' | 'firstName' | 'lastName'> };
export type ScreeningRecord = { id: string; screeningType: string; screenedAt: string; result: string; findings?: string | null; patient: Pick<Patient, 'patientNumber' | 'firstName' | 'lastName'> };

export async function getVaccinations() {
  const response = await api.get<VaccinationRecord[]>('/health-records/vaccinations');
  return response.data;
}

export async function getVaccinationStatus(patientId: string) {
  const response = await api.get(`/health-records/vaccinations/status/${patientId}`);
  return response.data;
}

export async function getScreenings() {
  const response = await api.get<ScreeningRecord[]>('/health-records/screenings');
  return response.data;
}

export async function createVaccination(data: { patientId: string; vaccineName: string; dose: string; receivedAt: string; sourceProvider?: string; vaccineType?: string; doseNumber?: number; nextDueAt?: string }) {
  const response = await api.post<VaccinationRecord>('/health-records/vaccinations', data);
  return response.data;
}

export async function createScreening(data: { patientId: string; screeningType: string; screenedAt: string; result: string; findings?: string }) {
  const response = await api.post<ScreeningRecord>('/health-records/screenings', data);
  return response.data;
}

export type DentalRecord = {
  id: string;
  examinedAt: string;
  courseYearSection?: string | null;
  toothChart?: Record<string, string> | null;
  plaqueLevel?: string | null;
  hasGingivitis: boolean;
  hasPeriodontitis: boolean;
  retainerUpper: boolean;
  retainerLower: boolean;
  bracesUpper: boolean;
  bracesLower: boolean;
  oralCondition?: string | null;
  fillingCount?: number | null;
  extractionCount?: number | null;
  needsOralProphylaxis: boolean;
  recommendation?: string | null;
  remarks?: string | null;
  dentistName?: string | null;
  waiverDueAt?: string | null;
  waiverSignedAt?: string | null;
  waiverSignedBy?: string | null;
  patient: Pick<Patient, 'patientNumber' | 'firstName' | 'lastName'>;
};

export type CreateDentalRecordInput = Omit<DentalRecord, 'id' | 'patient'> & { patientId: string; formMetadata?: Record<string, unknown> };

export async function getDentalRecords() {
  const response = await api.get<DentalRecord[]>('/dental-records');
  return response.data;
}

type DentalDashboardPatient = Pick<Patient, 'id' | 'firstName' | 'lastName' | 'patientNumber'>;
export type DentistDashboardSummary = {
  today: string;
  appointments: (Pick<Appointment, 'id' | 'scheduledAt' | 'purpose' | 'status'> & { patient: DentalDashboardPatient })[];
  records: (Pick<DentalRecord, 'id' | 'examinedAt' | 'oralCondition' | 'plaqueLevel' | 'recommendation'
    | 'fillingCount' | 'extractionCount' | 'hasGingivitis' | 'hasPeriodontitis' | 'needsOralProphylaxis'> & { patient: DentalDashboardPatient })[];
  certificates: { id: string; issuedAt: string; sentAt: string | null; purpose: string; type: string; patient: DentalDashboardPatient }[];
  followUps: { id: string; dueAt: string | null; kind: 'CERTIFICATE' | 'WAIVER' | 'TREATMENT'; patient: DentalDashboardPatient }[];
};

export async function getDentistDashboard() {
  return (await api.get<DentistDashboardSummary>('/dental-records/dashboard')).data;
}

export async function createDentalRecord(data: CreateDentalRecordInput) {
  const response = await api.post<DentalRecord>('/dental-records', data);
  return response.data;
}

export type CertificateStatus = 'ACTIVE' | 'REVOKED' | 'CORRECTED';
export type MedicalCertificate = { id: string; certificateNumber: string; type: string; purpose: string; issuedAt: string; validUntil?: string | null; remarks?: string | null; findings?: string | null; fitnessStatus?: string | null; recommendations?: string | null; followUpAt?: string | null; referredTo?: string | null; confinementType?: string | null; confinementFrom?: string | null; confinementUntil?: string | null; physicianName?: string | null; physicianLicenseNo?: string | null; physicianPtrNo?: string | null; physicianContact?: string | null; requiredImmunizations?: Record<string, boolean> | null; lateMinutes?: number | null; lateReason?: string | null; specialCare?: string | null; healthCounselling?: Record<string, { provided: boolean; providerName?: string; date?: string; remarks?: string }> | null; patientAcknowledgment?: { acknowledged: boolean; name?: string; relationship?: string; acknowledgedAt?: string } | null; physicianSignedAt?: string | null; formMetadata?: Record<string, unknown> | null; sentAt?: string | null; sentById?: string | null; status?: CertificateStatus | null; revokedAt?: string | null; revokedReason?: string | null; correctsId?: string | null; issuedBy?: { displayName: string } | null; revokedBy?: { displayName: string } | null; corrects?: { id: string; issuedAt: string } | null; correctedBy?: { id: string; issuedAt: string } | null; patient: Pick<Patient, 'id' | 'patientNumber' | 'firstName' | 'lastName' | 'type' | 'birthDate' | 'sex'> };

export async function getCertificates() {
  const response = await api.get<MedicalCertificate[]>('/certificates');
  return response.data;
}

export async function getMyCertificates() {
  const response = await api.get<MedicalCertificate[]>('/certificates/mine');
  return response.data;
}

export async function createCertificate(data: { patientId: string; type: string; purpose: string; validUntil?: string; remarks?: string; findings?: string; fitnessStatus?: string; recommendations?: string; followUpAt?: string; referredTo?: string; confinementType?: string; confinementFrom?: string; confinementUntil?: string; physicianName?: string; physicianLicenseNo?: string; physicianPtrNo?: string; physicianContact?: string; requiredImmunizations?: Record<string, boolean>; lateMinutes?: number; lateReason?: string; specialCare?: string; healthCounselling?: Record<string, unknown>; patientAcknowledgment?: Record<string, unknown>; physicianSignedAt?: string; formMetadata?: Record<string, unknown>; correctsId?: string }) {
  const response = await api.post<MedicalCertificate>('/certificates', data);
  return response.data;
}

export async function sendCertificate(id: string) {
  const response = await api.post<MedicalCertificate>(`/certificates/${id}/send`);
  return response.data;
}

export async function revokeCertificate(id: string, reason: string) {
  const response = await api.post<MedicalCertificate>(`/certificates/${id}/revoke`, { reason });
  return response.data;
}

export type EmergencyCase = { id: string; occurredAt: string; emergencyType: string; description: string; actionTaken: string; treatment?: string | null; disposition?: string | null; patient: Pick<Patient, 'patientNumber' | 'firstName' | 'lastName'> };

export async function getEmergencies() {
  const response = await api.get<EmergencyCase[]>('/emergencies');
  return response.data;
}

export async function createEmergency(data: { patientId: string; occurredAt: string; emergencyType: string; description: string; actionTaken: string; treatment?: string; disposition?: string; remarks?: string }) {
  const response = await api.post<EmergencyCase>('/emergencies', data);
  return response.data;
}

export type AnnouncementInput = {
  title: string;
  body: string;
  audience: string;
  scheduledAt?: string | null;
  expiresAt?: string | null;
  departmentId?: string | null;
  programId?: string | null;
};
export type Announcement = AnnouncementInput & {
  id: string;
  publishedAt?: string | null;
  lifecycle?: 'DRAFT' | 'SCHEDULED' | 'PUBLISHED' | 'EXPIRED' | 'ARCHIVED';
  read?: boolean;
};
export type AnnouncementEvent = { id: string; action: string; createdAt: string; actor?: { displayName: string } | null };
/** Mirrors the active CommunicationsController notification contract. */
export type Notification = {
  id: string;
  title: string;
  body: string;
  type: string;
  status: 'UNREAD' | 'READ';
  createdAt: string;
  metadata?: { href?: string; entityId?: string } | null;
};

export async function getAnnouncements(history = false) {
  const response = await api.get<Announcement[]>('/announcements', { params: history ? { history: true } : undefined });
  return response.data;
}

export async function createAnnouncement(data: AnnouncementInput) {
  const response = await api.post<Announcement>('/announcements', data);
  return response.data;
}

export async function publishAnnouncement(id: string) {
  const response = await api.post<Announcement>(`/announcements/${id}/publish`);
  return response.data;
}

export async function updateAnnouncement(id: string, data: AnnouncementInput) {
  return (await api.patch<Announcement>(`/announcements/${id}`, data)).data;
}

export async function archiveAnnouncement(id: string) {
  return (await api.post<Announcement>(`/announcements/${id}/archive`)).data;
}

export async function getAnnouncementHistory(id: string) {
  return (await api.get<AnnouncementEvent[]>(`/announcements/${id}/history`)).data;
}

export async function setAnnouncementRead(id: string, read: boolean) {
  return (await api.patch<{ read: boolean }>(`/announcements/${id}/read`, { read })).data;
}

export async function getNotifications() {
  const response = await api.get<Notification[]>('/notifications');
  return response.data;
}

export async function markNotificationRead(id: string) {
  const response = await api.post<Notification>(`/notifications/${id}/read`);
  return response.data;
}

export async function markAllNotificationsRead() {
  await api.post('/notifications/read-all');
}

export type ClinicConversation = {
  id: string;
  subject: string;
  topic: 'APPOINTMENT' | 'MEDICAL_CERTIFICATE' | 'MEDICAL_CLEARANCE' | 'HEALTH_REQUIREMENT' | 'VACCINATION_RECORD' | 'MEDICINE_PICKUP' | 'GENERAL_CLINIC_CONCERN';
  status: 'OPEN' | 'RESOLVED' | 'CLOSED';
  repliesEnabled: boolean;
  relatedType?: string | null;
  relatedId?: string | null;
  createdAt: string;
  updatedAt: string;
  resolvedAt?: string | null;
  patient: Pick<Patient, 'id' | 'patientNumber' | 'firstName' | 'lastName' | 'type'>;
  createdBy?: { id: string; displayName: string };
  participants?: { lastReadAt?: string | null; user?: { id: string; displayName: string } }[];
  messages: { id: string; content: string; allowReply: boolean; createdAt: string; sender: { id: string; displayName: string }; attachments?: { id: string; document: { id: string; filename: string; mimeType: string; sizeBytes: number } }[] }[];
};

async function messageAttachment(file?: File | null) {
  return file ? readPrivateUpload(file) : undefined;
}

export async function getConversations() {
  const response = await api.get<ClinicConversation[]>('/conversations');
  return response.data;
}

export async function getConversation(id: string) {
  const response = await api.get<ClinicConversation>(`/conversations/${id}`);
  return response.data;
}

export async function createConversation(data: { patientId: string; subject: string; topic: ClinicConversation['topic']; message: string; repliesEnabled: boolean; relatedType?: string; relatedId?: string }, file?: File | null) {
  const response = await api.post<ClinicConversation>('/conversations', { ...data, attachment: await messageAttachment(file) });
  return response.data;
}

export async function sendClinicMessage(id: string, content: string, templateKey?: string, file?: File | null) {
  const response = await api.post<ClinicConversation>(`/conversations/${id}/messages`, { content, templateKey, attachment: await messageAttachment(file) });
  return response.data;
}

export async function downloadPrivateDocument(id: string, filename: string) {
  const response = await api.get<Blob>(`/documents/${id}/content`, { responseType: 'blob' });
  const url = URL.createObjectURL(response.data);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export async function markConversationRead(id: string) { await api.post(`/conversations/${id}/read`); }
export async function resolveConversation(id: string) { const response = await api.post(`/conversations/${id}/resolve`); return response.data; }
export async function reopenConversation(id: string) { const response = await api.post(`/conversations/${id}/reopen`); return response.data; }

export type ReportsSummary = { patients: number; visitsToday: number; visitsCompleted: number; appointmentsUpcoming: number; pendingRequirements: number; clearancesForReview: number; medicines: number; lowStock: number };

export async function getReportsSummary() {
  const response = await api.get<ReportsSummary>('/reports/summary');
  return response.data;
}

export type ReportDomain = 'ALL' | 'CLINICAL' | 'COMPLIANCE' | 'INVENTORY';
export type ReportPatientType = 'ALL' | 'STUDENT' | 'FACULTY' | 'STAFF';
export type ReportFilters = { from: string; to: string; domain: ReportDomain; patientType: ReportPatientType };
export type OperationalReport = {
  generatedAt: string;
  period: { from: string; to: string };
  filters: { domain: ReportDomain; patientType: ReportPatientType };
  activePatients: number;
  clinical: { visits: number; completedVisits: number; appointments: number } | null;
  compliance: { evidenceSubmitted: number; evidenceVerified: number; clearancesRequested: number; clearancesIssued: number } | null;
  inventory: { medicines: number; lowStock: number; transactions: number } | null;
};

function reportParams(filters: ReportFilters) {
  return {
    from: filters.from,
    to: filters.to,
    domain: filters.domain,
    patientType: filters.patientType === 'ALL' ? undefined : filters.patientType,
  };
}

export async function getOperationalReport(filters: ReportFilters) {
  const response = await api.get<OperationalReport>('/reports/operational', { params: reportParams(filters) });
  return response.data;
}

export async function exportOperationalReport(filters: ReportFilters) {
  const response = await api.post<Blob>('/reports/operational/export', undefined, {
    params: reportParams(filters),
    responseType: 'blob',
  });
  const disposition = response.headers['content-disposition'] as string | undefined;
  const filename = disposition?.match(/filename="?([^";]+)"?/i)?.[1] ?? 'clinicka-operational-report.csv';
  const url = URL.createObjectURL(response.data);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export type AdminUser = { id: string; email: string; displayName: string; status: string; patientId?: string | null; patient?: { patientNumber: string; firstName: string; lastName: string; type: string } | null; isTemporary: boolean; roles: { id: string; name: string }[]; createdAt: string };

export async function getAdminUsers(params: { page: number; limit: number; search?: string; role?: string; status?: string }) {
  const response = await api.get<{ data: AdminUser[]; meta: { page: number; limit: number; total: number; totalPages: number } }>('/users', { params });
  return response.data;
}

export async function createAdminUser(data: {
  email: string;
  password: string;
  displayName: string;
  role: 'ADMINISTRATOR' | 'CLINIC_NURSE' | 'CLINIC_STAFF';
}) {
  const response = await api.post<AdminUser>('/users', data);
  return response.data;
}

export async function updateAdminUserStatus(id: string, status: string) {
  return (await api.patch<AdminUser>(`/users/${id}`, { status })).data;
}

export async function changeAdminUserRole(id: string, role: string) {
  return (await api.post<AdminUser>(`/users/${id}/roles`, { role })).data;
}

export async function resetAdminUserPassword(id: string, password: string) {
  return (await api.post<{ message: string }>(`/users/${id}/password-reset`, { password })).data;
}

export type AdminAccountActivity = { id: string; action: string; createdAt: string; actor: { displayName: string } | null; previous: string | null; next: string | null };

export async function getAdminUserActivity(id: string, page: number) {
  return (await api.get<{ data: AdminAccountActivity[]; total: number; page: number; totalPages: number }>(`/users/${id}/activity`, { params: { page } })).data;
}

export type AdminRole = { id: string; name: string; description?: string | null; _count: { users: number }; permissions: { permission: { key: string; description?: string | null } }[] };

export async function getAdminRoles() {
  const response = await api.get<AdminRole[]>('/users/roles');
  return response.data;
}

export type AcademicYear = { id: string; label: string; startsAt: string; endsAt: string; isActive: boolean; archiveStatus: 'ACTIVE' | 'ARCHIVED'; semesters: { id: string; label: string; term: string; startsAt: string; endsAt: string; isActive: boolean; archiveStatus: 'ACTIVE' | 'ARCHIVED' }[]; _count: { requirements: number; clearances: number } };

export type ActiveAcademicPeriod = {
  academicYear: { id: string; label: string } | null;
  semester: { id: string; label: string } | null;
};

export async function getActiveAcademicPeriod() {
  const response = await api.get<ActiveAcademicPeriod>('/academic-years/active');
  return response.data;
}

export async function getAcademicYears() {
  const response = await api.get<AcademicYear[]>('/academic-years');
  return response.data;
}

export async function createAcademicYear(data: { label: string; startsAt: string; endsAt: string }) {
  const response = await api.post<AcademicYear>('/academic-years', data);
  return response.data;
}

export async function createSemester(data: { academicYearId: string; term: string; label: string; startsAt: string; endsAt: string }) {
  const response = await api.post<AcademicYear['semesters'][number]>('/academic-years/semesters', data);
  return response.data;
}

export async function activateAcademicYear(id: string) {
  const response = await api.post<AcademicYear>(`/academic-years/${id}/activate`);
  return response.data;
}

export async function activateSemester(id: string) {
  const response = await api.post<AcademicYear['semesters'][number]>(`/academic-years/semesters/${id}/activate`);
  return response.data;
}

export async function archiveAcademicYear(id: string) {
  const response = await api.post<AcademicYear>(`/academic-years/${id}/archive`);
  return response.data;
}

export async function archiveSemester(id: string) {
  const response = await api.post<AcademicYear['semesters'][number]>(`/academic-years/semesters/${id}/archive`);
  return response.data;
}

export type AuditLog = { id: string; action: string; entity: string; entityId?: string | null; createdAt: string; actor?: { displayName: string; email: string } | null };

export async function getAuditLogs(action?: string, entity?: string, entityId?: string) {
  const response = await api.get<AuditLog[]>('/audit-logs', { params: { action: action || undefined, entity: entity || undefined, entityId: entityId || undefined } });
  return response.data;
}

export type MedicineBatchState = 'AVAILABLE' | 'EXPIRING_SOON' | 'EXPIRED' | 'DEPLETED';
export type MedicineBatch = { id: string; batchNumber: string; quantity: number; expiresAt: string; supplier?: string | null; state: MedicineBatchState; dispensable: boolean };
export type Medicine = { id: string; name: string; genericName?: string | null; brand?: string | null; category?: string | null; dosageForm: string; unit: string; reorderLevel: number; stock: number; totalStock: number; expiredStock: number; stockState: 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK'; lowStock: boolean; batches: MedicineBatch[] };

export async function getMedicines() {
  const response = await api.get<Medicine[]>('/inventory/medicines');
  return response.data;
}

export async function createMedicine(data: { name: string; genericName?: string; brand?: string; category?: string; dosageForm: string; unit: string; reorderLevel: number }) {
  const response = await api.post<Medicine>('/inventory/medicines', data);
  return response.data;
}

export async function updateMedicineInventory(id: string, data: { category?: string | null; reorderLevel?: number }) {
  return (await api.patch<Medicine>(`/inventory/medicines/${id}`, data)).data;
}

export type StockAdjustmentType = 'ADJUSTMENT' | 'DAMAGED' | 'LOST' | 'EXPIRED';
export async function adjustMedicineStock(id: string, data: { type: StockAdjustmentType; quantity: number; expectedQuantity: number; reason: string }) {
  return (await api.post(`/inventory/batches/${id}/adjust`, data)).data;
}

export type InventoryReconciliation = {
  batchId: string; medicineId: string; medicine: string; batchNumber: string; quantity: number; ledgerQuantity: number; difference: number;
};
export async function getInventoryReconciliation() {
  return (await api.get<InventoryReconciliation[]>('/inventory/reconciliation')).data;
}
export async function reconcileMedicineStock(id: string, data: {
  countedQuantity: number; expectedQuantity: number; expectedLedgerQuantity: number; reason: string;
}) {
  return (await api.post(`/inventory/batches/${id}/reconcile`, data)).data;
}

export async function stockInMedicine(data: { medicineId: string; batchNumber: string; expiresAt: string; quantity: number; supplier?: string }) {
  const response = await api.post('/inventory/stock-in', data);
  return response.data;
}

export type InventoryTransaction = {
  id: string;
  type: 'STOCK_IN' | 'ADJUSTMENT' | 'DISPENSE' | 'RETURNED' | 'EXPIRED' | 'DAMAGED' | 'LOST';
  quantity: number;
  reason?: string | null;
  actorId?: string | null;
  actor?: { displayName: string } | null;
  createdAt: string;
  medicineBatch: { id: string; batchNumber: string; medicine: Pick<Medicine, 'id' | 'name' | 'genericName' | 'unit'> };
};

export async function getInventoryTransactions(filters: { type?: string; medicineId?: string; batchId?: string; search?: string; from?: string; to?: string; page?: number } = {}) {
  const response = await api.get<InventoryTransaction[]>('/inventory/transactions', { params: filters });
  return response.data;
}

export type Dispensation = { id: string; clinicVisitId: string | null; createdAt: string; patient: Pick<Patient, 'patientNumber' | 'firstName' | 'lastName'>; clinicVisit?: Pick<ClinicVisit, 'id' | 'visitDate' | 'status'> | null; items: { quantity: number; medicineBatch: { batchNumber: string; medicine: { name: string } } }[] };

export async function getDispensations() {
  const response = await api.get<Dispensation[]>('/inventory/dispensing');
  return response.data;
}

export async function createDispensation(data: { patientId: string; clinicVisitId: string; items: { medicineBatchId: string; quantity: number; instructions?: string }[]; notes?: string }) {
  const response = await api.post<Dispensation>('/inventory/dispensing', data);
  return response.data;
}

export function setSession(session: AuthSession) {
  lastRotation = undefined;
  localStorage.setItem(ACCESS_TOKEN_KEY, session.accessToken);
  localStorage.setItem(REFRESH_TOKEN_KEY, session.refreshToken);
  localStorage.setItem('clinicka.user', JSON.stringify(session.user));
}

export function clearSession(reason?: 'expired') {
  lastRotation = undefined;
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
  localStorage.removeItem('clinicka.user');
  window.dispatchEvent(new CustomEvent(SESSION_CLEARED_EVENT, { detail: reason }));
}

export function getAccessToken() {
  return localStorage.getItem(ACCESS_TOKEN_KEY);
}

export function getRefreshToken() {
  return localStorage.getItem(REFRESH_TOKEN_KEY);
}

export type ClinicReportFilters = {
  from: string; to: string; patientType?: 'STUDENT' | 'FACULTY' | 'STAFF';
  departmentId?: string; programId?: string; academicYearId?: string; semesterId?: string;
  grouping?: 'WEEK' | 'MONTH'; page?: number; limit?: number;
};
export type ClinicUtilization = {
  period: { from: string; to: string }; totalVisits: number; uniquePatients: number;
  patientTypes: UtilizationGroup[]; departments: UtilizationGroup[]; programs: UtilizationGroup[]; weeks: UtilizationGroup[]; months: UtilizationGroup[];
};
export type UtilizationGroup = { id: string; label: string; visits: number; uniquePatients: number };
export type MedicineSummaryRow = { id: string; period: string; medicine: string; unit: string; quantity: number; transactions: number };
export type ClinicLogbookRow = { id: string; date: string; patient: string; gender: string; age: number | null; positionCourse: string; diagnosis: string; medicalOrders: string; remarksFollowUp: string };
export async function getClinicReportOptions() {
  const response = await api.get<{ departments: { id: string; name: string; programs: { id: string; name: string }[] }[]; academicYears: AcademicYear[] }>('/reports/options');
  return response.data;
}
export async function getClinicUtilization(filters: ClinicReportFilters) { return (await api.get<ClinicUtilization>('/reports/utilization', { params: filters })).data; }
export async function getMedicineSummary(filters: ClinicReportFilters) { return (await api.get<{ period: { from: string; to: string }; grouping: string; rows: MedicineSummaryRow[] }>('/reports/medicine-summary', { params: filters })).data; }
export async function getClinicLogbook(filters: ClinicReportFilters) { return (await api.get<{ rows: ClinicLogbookRow[]; total: number; page: number; limit: number }>('/reports/logbook', { params: filters })).data; }
export async function exportClinicReport(kind: 'utilization' | 'medicine-summary' | 'logbook', filters: ClinicReportFilters) {
  const response = await api.post<Blob>('/reports/' + kind + '/export', undefined, { params: filters, responseType: 'blob' });
  const url = URL.createObjectURL(response.data);
  const link = document.createElement('a'); link.href = url; link.download = 'clinicka-' + kind + '.csv'; link.click(); URL.revokeObjectURL(url);
}

export type AppointmentDoctor = { id: string; displayName: string };
export type DoctorSchedule = { id: string; doctorId: string; startsAt: string; endsAt: string; recursWeekly: boolean; recurrenceEndsAt: string | null; isActive: boolean; doctor: AppointmentDoctor };
export type ClinicClosure = { id: string; title: string; type: 'HOLIDAY' | 'CLINIC_CLOSURE'; startsAt: string; endsAt: string; isActive: boolean };
export async function getAppointmentDoctors() { return (await api.get<AppointmentDoctor[]>('/appointments/doctors')).data; }
export async function getDoctorSchedules(params: { from: string; to: string }) { return (await api.get<DoctorSchedule[]>('/appointments/doctor-schedules', { params })).data; }
export async function getDoctorAvailability(params: { doctorId: string; from: string; to: string; durationMins: number; patientId?: string }) {
  return (await api.get<{ doctorId: string; timezone: string; days: { date: string; starts: string[] }[] }>('/appointments/availability', { params })).data;
}
export type DoctorScheduleInput = { doctorId: string; startsAt: string; endsAt: string; recursWeekly: boolean; recurrenceEndsAt?: string };
export async function createDoctorSchedule(data: DoctorScheduleInput) { return (await api.post<DoctorSchedule>('/appointments/doctor-schedules', data)).data; }
export async function updateDoctorSchedule(id: string, data: DoctorScheduleInput) { return (await api.patch<DoctorSchedule>('/appointments/doctor-schedules/' + id, data)).data; }
export async function closeDoctorSchedule(id: string) { return (await api.patch('/appointments/doctor-schedules/' + id + '/close')).data; }
export async function reopenDoctorSchedule(id: string) { return (await api.patch('/appointments/doctor-schedules/' + id + '/reopen')).data; }
export async function deleteDoctorSchedule(id: string) { return (await api.delete('/appointments/doctor-schedules/' + id)).data; }
export async function getClinicClosures(params: { from: string; to: string }) { return (await api.get<ClinicClosure[]>('/appointments/closures', { params })).data; }
export async function createClinicClosure(data: Omit<ClinicClosure, 'id' | 'isActive'>) { return (await api.post<ClinicClosure>('/appointments/closures', data)).data; }
export async function updateClinicClosure(id: string, data: Omit<ClinicClosure, 'id' | 'isActive'>) { return (await api.patch<ClinicClosure>('/appointments/closures/' + id, data)).data; }
export async function closeClinicClosure(id: string) { return (await api.patch('/appointments/closures/' + id + '/close')).data; }
export async function reopenClinicClosure(id: string) { return (await api.patch('/appointments/closures/' + id + '/reopen')).data; }
export async function deleteClinicClosure(id: string) { return (await api.delete('/appointments/closures/' + id)).data; }
