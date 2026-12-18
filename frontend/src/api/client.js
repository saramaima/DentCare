const base = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '');
const tokenKey = 'dentcare.session';

export const session = {
  read: () => sessionStorage.getItem(tokenKey) || globalThis.localStorage?.getItem(tokenKey),
  save(token, remember = false) {
    if (remember) {
      sessionStorage.removeItem(tokenKey);
      globalThis.localStorage.setItem(tokenKey,token);
    } else {
      globalThis.localStorage?.removeItem(tokenKey);
      sessionStorage.setItem(tokenKey,token);
    }
  },
  clear() {
    sessionStorage.removeItem(tokenKey);
    globalThis.localStorage?.removeItem(tokenKey);
  },
};

export class ApiError extends Error {
  constructor(status, code, message, fields = {}) {
    super(message);
    Object.assign(this, { status, code, fields });
  }
}

export async function api(path, { method = 'GET', body, query = {}, signal } = {}) {
  const params = new URLSearchParams(
    Object.entries(query).filter(([, value]) => value !== '' && value != null),
  );
  const token = session.read();
  const publicAuth = path.startsWith('/auth/');
  try {
    if (__DENTCARE_MOCK__) {
      const { mockRequest } = await import('./mock.js');
      return await mockRequest(path, method, body, params, token);
    }
    const headers = { Accept: 'application/json' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (token && !publicAuth) headers.Authorization = 'Bearer ' + token;
    const response = await fetch(base + path + (params.size ? '?' + params : ''), {
      method, headers, signal, cache: 'no-store',
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || result?.success !== true) {
      throw new ApiError(response.status, result?.error?.code || 'UNEXPECTED', result?.error?.message,
        result?.error?.fields || {});
    }
    return result;
  } catch (error) {
    if (error.status === 401 && !publicAuth && token && !signal?.aborted && session.read() === token) {
      session.clear();
      window.dispatchEvent(new Event('dentcare:expired'));
    }
    if (error.name === 'AbortError' || error instanceof ApiError) throw error;
    throw new ApiError(0, navigator.onLine ? 'UNEXPECTED' : 'OFFLINE');
  }
}
