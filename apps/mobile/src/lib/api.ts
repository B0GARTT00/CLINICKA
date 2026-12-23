import { Platform } from 'react-native';
import Constants from 'expo-constants';
import type { AuthSession, AuthUser } from '../../../../packages/types/src';

export type { AuthSession, AuthUser };

function developmentServerUrl() {
  // Expo Go's LAN development host is the computer serving the app bundle.
  // Only infer an API address from a private LAN address, never an Expo tunnel.
  const host = Constants.expoConfig?.hostUri?.replace(/^\w+:\/\//, '').split(':')[0];
  const privateHost = host && /^(?:10\.\d{1,3}|192\.168|172\.(?:1[6-9]|2\d|3[01]))\.\d{1,3}\.\d{1,3}$/.test(host);
  if (privateHost && host) return `http://${host}:3000/api/v1`;
  return Platform.OS === 'android' ? 'http://10.0.2.2:3000/api/v1' : 'http://localhost:3000/api/v1';
}

export const apiUrl = (process.env.EXPO_PUBLIC_API_URL || (__DEV__ ? developmentServerUrl() : '')).replace(
  /\/+$/,
  '',
);

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    readonly code?: string,
  ) {
    super(message);
  }
}

export async function apiRequest<T>(
  path: string,
  options: { method?: string; body?: unknown; token?: string } = {},
): Promise<T> {
  if (!apiUrl || (!__DEV__ && !apiUrl.startsWith('https://'))) {
    throw new ApiError('The clinic server address must be configured with HTTPS.');
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(`${apiUrl}${path}`, {
      method: options.method ?? 'GET',
      headers: {
        Accept: 'application/json',
        ...(options.body !== undefined && { 'Content-Type': 'application/json' }),
        ...(options.token && { Authorization: `Bearer ${options.token}` }),
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: controller.signal,
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      const message = Array.isArray(payload?.details)
        ? payload.details.join(' ')
        : payload?.message;
      throw new ApiError(
        response.status >= 500
          ? 'The clinic server is temporarily unavailable. Try again shortly.'
          : typeof message === 'string'
            ? message
            : 'The request could not be completed.',
        response.status,
        payload?.code,
      );
    }
    return payload as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(
      __DEV__ ? `Cannot connect to the clinic server at ${apiUrl}. Check that the API is running and your phone is on the same Wi-Fi.` : 'Cannot connect to the clinic server. Check your connection and try again.',
    );
  } finally {
    clearTimeout(timeout);
  }
}

export function isPatient(user: AuthUser) {
  return user.roles.some((role) => role === 'STUDENT' || role === 'FACULTY_STAFF');
}

export function roleLabel(role: string) {
  return (
    (
      {
        STUDENT: 'Student',
        FACULTY_STAFF: 'Faculty / staff',
        CLINIC_NURSE: 'Clinic nurse',
        CLINIC_STAFF: 'Clinic staff',
        DOCTOR: 'Doctor',
        DENTIST: 'Dentist',
        ADMINISTRATOR: 'Administrator',
      } as Record<string, string>
    )[role] ?? role.replaceAll('_', ' ')
  );
}

export type PatientName = {
  id?: string;
  firstName: string;
  lastName: string;
  patientNumber?: string;
};
export type Visit = {
  id: string;
  visitDate: string;
  status: string;
  chiefComplaint?: string;
  patient?: PatientName;
  clinician?: { displayName: string };
};
export type PatientProfile = PatientName & {
  id: string;
  type: string;
  email?: string;
  phone?: string;
  visits?: Visit[];
  allergies?: { id: string; allergen: string; isActive: boolean }[];
  vaccinations?: { id: string; vaccineName: string; dose: string; receivedAt: string }[];
  screenings?: { id: string; screeningType: string; screenedAt: string; result: string }[];
};
export type Appointment = {
  id: string;
  scheduledAt: string;
  purpose: string;
  status: string;
  patient: PatientName;
  assignedTo?: { displayName: string };
  visits?: Visit[];
};
export type Requirement = { id: string; name: string; description?: string; deadline?: string };
export type Submission = {
  id: string;
  status: string;
  notes?: string;
  requirement: { id?: string; name: string };
  submittedAt: string;
};
export type Clearance = {
  id: string;
  type: string;
  status: string;
  remarks?: string;
  academicYear: { label: string };
  createdAt?: string;
  patient?: PatientName;
};
export type Certificate = {
  id: string;
  certificateNumber: string;
  type: string;
  purpose: string;
  issuedAt: string;
  status?: string;
  fitnessStatus?: string;
  validUntil?: string;
  findings?: string;
  recommendations?: string;
  issuedBy?: { displayName: string };
  patient?: PatientName;
};
export type Notice = {
  id: string;
  title: string;
  body: string;
  publishedAt?: string;
  read?: boolean;
};
export type Notification = {
  id: string;
  title: string;
  body: string;
  status: 'READ' | 'UNREAD';
  createdAt: string;
};
export type DentalDashboard = {
  appointments: Appointment[];
  records: {
    id: string;
    examinedAt: string;
    oralCondition?: string;
    recommendation?: string;
    patient: PatientName;
  }[];
  certificates: Certificate[];
  followUps: { id: string; dueAt?: string; kind: string; patient: PatientName }[];
};
export type Medicine = {
  id: string;
  name: string;
  stock: number;
  reorderLevel: number;
  stockState: string;
};
export type AdminUser = {
  id: string;
  displayName: string;
  email: string;
  status: string;
  roles: { name: string }[];
};
export type UserList = { data: AdminUser[]; meta: { total: number; totalPages: number } };
