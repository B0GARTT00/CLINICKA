import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import * as SecureStore from 'expo-secure-store';
import { ApiError, apiRequest, type AuthSession } from './api';

const key = 'clinicka.refreshToken';

async function readToken() {
  return (await SecureStore.isAvailableAsync()) ? SecureStore.getItemAsync(key) : null;
}

async function persistToken(token: string | null) {
  if (!(await SecureStore.isAvailableAsync())) return;
  if (token) await SecureStore.setItemAsync(key, token);
  else await SecureStore.deleteItemAsync(key);
}

type RequestOptions = { method?: string; body?: unknown };
type AuthContextValue = {
  session: AuthSession | null;
  loading: boolean;
  restoreError: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  restore: () => Promise<void>;
  request: <T>(path: string, options?: RequestOptions) => Promise<T>;
};
const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const current = useRef<AuthSession | null>(null);
  const generation = useRef(0);
  const rotation = useRef<Promise<AuthSession> | null>(null);
  const writes = useRef<Promise<void>>(Promise.resolve());

  const save = useCallback(async (next: AuthSession | null, expected: number) => {
    if (generation.current !== expected) return;
    const write = writes.current
      .catch(() => undefined)
      .then(async () => {
        if (generation.current === expected) await persistToken(next?.refreshToken ?? null);
      });
    writes.current = write;
    await write;
    if (generation.current !== expected) return;
    current.current = next;
    setSession(next);
  }, []);

  const rotate = useCallback(
    (refreshToken: string) => {
      if (rotation.current) return rotation.current;
      const expected = generation.current;
      const promise = apiRequest<AuthSession>('/auth/refresh', {
        method: 'POST',
        body: { refreshToken },
      })
        .then(async (next) => {
          await save(next, expected);
          if (generation.current !== expected)
            throw new ApiError('Your session has changed. Sign in again.', 401);
          return next;
        })
        .finally(() => {
          if (rotation.current === promise) rotation.current = null;
        });
      rotation.current = promise;
      return promise;
    },
    [save],
  );

  const restore = useCallback(async () => {
    setLoading(true);
    setRestoreError(null);
    try {
      const token = await readToken();
      if (token) await rotate(token);
    } catch (error) {
      if (error instanceof ApiError && [401, 403].includes(error.status ?? 0))
        await save(null, generation.current);
      else
        setRestoreError(error instanceof Error ? error.message : 'Unable to restore the session.');
    } finally {
      setLoading(false);
    }
  }, [rotate, save]);

  useEffect(() => {
    void restore();
  }, [restore]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const expected = ++generation.current;
      const next = await apiRequest<AuthSession>('/auth/login', {
        method: 'POST',
        body: { email: email.trim(), password },
      });
      await save(next, expected);
      setRestoreError(null);
    },
    [save],
  );

  const signOut = useCallback(async () => {
    const previous = current.current;
    const expected = ++generation.current;
    current.current = null;
    setSession(null);
    setRestoreError(null);
    try {
      await save(null, expected);
    } catch {
      setRestoreError('Unable to clear the saved session. Retry signing out.');
    }
    if (previous)
      await apiRequest('/auth/logout', {
        method: 'POST',
        token: previous.accessToken,
        body: { refreshToken: previous.refreshToken },
      }).catch(() => undefined);
  }, [save]);

  const request = useCallback(
    async <T,>(path: string, options: RequestOptions = {}) => {
      const previous = current.current;
      if (!previous) throw new ApiError('Sign in to continue.', 401);
      try {
        return await apiRequest<T>(path, { ...options, token: previous.accessToken });
      } catch (error) {
        if (!(error instanceof ApiError) || error.status !== 401) throw error;
        if (!current.current || current.current.user.id !== previous.user.id)
          throw new ApiError('Your session has changed.', 401);
        const expected = generation.current;
        try {
          const next =
            current.current.accessToken !== previous.accessToken
              ? current.current
              : await rotate(previous.refreshToken);
          if (expected !== generation.current) throw new ApiError('Your session has changed.', 401);
          return await apiRequest<T>(path, { ...options, token: next.accessToken });
        } catch (refreshError) {
          if (
            expected === generation.current &&
            refreshError instanceof ApiError &&
            [401, 403].includes(refreshError.status ?? 0)
          )
            await save(null, expected);
          throw refreshError;
        }
      }
    },
    [rotate, save],
  );

  return (
    <AuthContext.Provider
      value={{ session, loading, restoreError, signIn, signOut, restore, request }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('AuthProvider is required.');
  return context;
}
