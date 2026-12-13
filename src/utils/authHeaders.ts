/**
 * Utility cung cấp Authorization Header chứa JWT Token cho mọi request gọi tới Backend
 */
export function getJwtToken(): string | null {
  try {
    const directToken = localStorage.getItem('aaa_jwt_token');
    if (directToken && directToken.trim() && !directToken.trim().startsWith('auth_')) {
      return directToken.trim();
    }
    const raw = localStorage.getItem('aaa_admin_auth') || sessionStorage.getItem('aaa_admin_auth');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed.token && String(parsed.token).trim() && !String(parsed.token).trim().startsWith('auth_')) {
        return String(parsed.token).trim();
      }
    }
  } catch {
    // ignore
  }
  return null;
}

export function getAuthHeaders(): Record<string, string> {
  const token = getJwtToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export function appendWsAuthToken(wsUrl: string): string {
  const token = getJwtToken();
  if (!token) return wsUrl;
  const separator = wsUrl.includes('?') ? '&' : '?';
  return `${wsUrl}${separator}token=${encodeURIComponent(token)}`;
}

let isWebInterceptorInstalled = false;

/**
 * Tự động gắn JWT Authorization Header cho toàn bộ lệnh fetch('/api/...')
 * và gắn JWT token cho kết nối WebSocket '/ws' trên AAA_Web
 */
export function installWebAuthInterceptor(): void {
  if (typeof window === 'undefined' || isWebInterceptorInstalled) return;
  isWebInterceptorInstalled = true;

  const originalFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    let urlString = '';
    if (typeof input === 'string') {
      urlString = input;
    } else if (input instanceof URL) {
      urlString = input.toString();
    } else if (input instanceof Request) {
      urlString = input.url;
    }

    const isBackendApi = urlString.startsWith('/api/') || urlString === '/api' || urlString.includes('/api/');
    if (!isBackendApi) {
      return originalFetch(input, init);
    }

    const headers = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
    const token = getJwtToken();
    if (token && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${token}`);
    }

    return originalFetch(input, {
      ...init,
      headers,
    });
  };

  const OriginalWebSocket = window.WebSocket;
  const AuthWebSocket = function (this: WebSocket, url: string | URL, protocols?: string | string[]) {
    const rawUrl = typeof url === 'string' ? url : url.toString();
    const isViteHmr = rawUrl.includes('vite') || rawUrl.includes(':5173') || rawUrl.includes(':5174');
    const isIotWs = !isViteHmr && (rawUrl.includes('/ws') || rawUrl.includes(':5000'));
    const finalUrl = isIotWs && !rawUrl.includes('token=') ? appendWsAuthToken(rawUrl) : rawUrl;
    return protocols ? new OriginalWebSocket(finalUrl, protocols) : new OriginalWebSocket(finalUrl);
  } as unknown as typeof WebSocket;

  AuthWebSocket.prototype = OriginalWebSocket.prototype;
  Object.assign(AuthWebSocket, {
    CONNECTING: OriginalWebSocket.CONNECTING,
    OPEN: OriginalWebSocket.OPEN,
    CLOSING: OriginalWebSocket.CLOSING,
    CLOSED: OriginalWebSocket.CLOSED,
  });
  window.WebSocket = AuthWebSocket;
}

/**
 * Wrapper cho fetch tự động gắn Authorization Header
 */
export async function authFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const headers = new Headers(init?.headers || {});
  const authHeaders = getAuthHeaders();
  for (const [key, val] of Object.entries(authHeaders)) {
    if (!headers.has(key)) {
      headers.set(key, val);
    }
  }
  return fetch(input, {
    ...init,
    headers,
  });
}
