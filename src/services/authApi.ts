import { AuthUser } from '../types/auth';

const AUTH_TOKEN_KEY = 'rea_auth_token';

export function getStoredToken(): string | null {
  try {
    return window.localStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      window.localStorage.setItem(AUTH_TOKEN_KEY, token);
    } else {
      window.localStorage.removeItem(AUTH_TOKEN_KEY);
    }
  } catch {
    // Ignore storage restrictions
  }
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch(path, { ...init, headers });
  } catch {
    throw new Error('Cannot reach backend server. Start it with "npm run server".');
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status >= 500 && !data.error) {
      throw new Error('Backend server is not running on port 4000. Start it with "npm run server" or restart "npm run dev".');
    }
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function signupRequest(
  name: string,
  email: string,
  password: string
): Promise<{ token: string; user: AuthUser }> {
  const data = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify({ name, email, password }),
  });
  setStoredToken(data.token);
  return data;
}

export async function loginRequest(
  email: string,
  password: string
): Promise<{ token: string; user: AuthUser }> {
  const data = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  setStoredToken(data.token);
  return data;
}

export async function requestOtp(
  email: string
): Promise<{ ok: boolean; message: string; devOtp?: string }> {
  return apiFetch<{ ok: boolean; message: string; devOtp?: string }>('/api/auth/otp/request', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export async function verifyOtp(
  email: string,
  code: string,
  name?: string
): Promise<{ token: string; user: AuthUser }> {
  const data = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/otp/verify', {
    method: 'POST',
    body: JSON.stringify({ email, code, name }),
  });
  setStoredToken(data.token);
  return data;
}

export async function googleLoginRequest(payload: {
  credential?: string;
  email?: string;
  name?: string;
}): Promise<{ token: string; user: AuthUser }> {
  const data = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/google', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  setStoredToken(data.token);
  return data;
}

export async function fetchCurrentUser(): Promise<AuthUser | null> {
  const token = getStoredToken();
  if (!token) return null;
  try {
    const data = await apiFetch<{ user: AuthUser }>('/api/auth/me');
    return data.user;
  } catch {
    setStoredToken(null);
    return null;
  }
}

export async function logRepairEvent(payload: {
  fileName: string;
  format: string;
  fileSizeBytes: number;
  status: string;
  sheetsRecovered: number;
}): Promise<void> {
  try {
    await apiFetch('/api/repairs', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  } catch {
    // Telemetry should never interrupt local repair workflow
  }
}
