import type { AuthUser } from '@clinicka/types';
import type { SignupAffiliation } from '../services/api';
import { createContext } from 'react';

export type AuthContextValue = {
  user: AuthUser | null;
  isAuthenticated: boolean;
  sessionExpired?: boolean;
  login: (email: string, password: string) => Promise<void>;
  signup: (email: string, displayName: string, password: string, patientType: 'STUDENT', affiliation: SignupAffiliation, verificationSessionId?: string) => Promise<{ message: string; verificationUrl?: string }>;
  logout: () => Promise<void>;
};

export const AuthContext = createContext<AuthContextValue | null>(null);
