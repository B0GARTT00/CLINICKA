import axios, { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, clearSession, getAccessToken, SESSION_CLEARED_EVENT, setSession } from './api';

const oldAdapter = api.defaults.adapter;
const user = { id: 'account-1', email: 'clinic@example.test', displayName: 'Clinic User', roles: [] };
const initial = { accessToken: 'old-access', refreshToken: 'old-refresh', user };

function response(config: InternalAxiosRequestConfig, status: number): AxiosResponse {
  return { config, status, statusText: '', headers: {}, data: {} };
}

afterEach(() => {
  api.defaults.adapter = oldAdapter;
  vi.restoreAllMocks();
  clearSession();
});

describe('session recovery', () => {
  it('shares one refresh across concurrent expired requests', async () => {
    setSession(initial);
    api.defaults.adapter = async (config) => {
      if (config.headers.Authorization === 'Bearer new-access') return response(config, 200);
      throw new AxiosError('Unauthorized', undefined, config, undefined, response(config, 401));
    };
    const refresh = vi.spyOn(axios, 'post').mockResolvedValue({ data: { ...initial, accessToken: 'new-access', refreshToken: 'new-refresh' } });
    await Promise.all([api.get('/patients'), api.get('/notifications')]);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(getAccessToken()).toBe('new-access');
  });

  it.each([401, 503])('handles refresh failure %s without mistaking an outage for expiry', async (status) => {
    setSession(initial);
    api.defaults.adapter = async (config) => { throw new AxiosError('Unauthorized', undefined, config, undefined, response(config, 401)); };
    vi.spyOn(axios, 'post').mockRejectedValue(new AxiosError('Refresh failed', undefined, undefined, undefined, { status } as AxiosResponse));
    const cleared = vi.fn();
    window.addEventListener(SESSION_CLEARED_EVENT, cleared);
    try {
      await expect(api.get('/patients')).rejects.toMatchObject(status === 401 ? { code: 'SESSION_EXPIRED' } : { response: { status } });
      expect(getAccessToken()).toBe(status === 401 ? null : initial.accessToken);
      if (status === 401) expect(cleared).toHaveBeenCalledWith(expect.objectContaining({ detail: 'expired' }));
      else expect(cleared).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener(SESSION_CLEARED_EVENT, cleared);
    }
  });

  it('leaves an invalid login to the sign-in form', async () => {
    api.defaults.adapter = async (config) => { throw new AxiosError('Invalid credentials', undefined, config, undefined, response(config, 401)); };
    const refresh = vi.spyOn(axios, 'post');
    await expect(api.post('/auth/login')).rejects.toMatchObject({ response: { status: 401 } });
    expect(refresh).not.toHaveBeenCalled();
  });
});
