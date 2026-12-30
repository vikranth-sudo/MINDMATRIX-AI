import axios from 'axios';

export const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

export function getCsrfTokenFromCookie(): string | null {
  const match = document.cookie.match(/(?:^|;\s*)mm_csrf=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 120000,
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  const method = (config.method || 'get').toUpperCase();
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    const csrf = getCsrfTokenFromCookie();
    if (csrf) {
      config.headers['X-CSRF-Token'] = csrf;
    }
  }
  return config;
});

let isRefreshing = false;
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    if (
      error.response?.status === 401 &&
      !original._retry &&
      !original.url?.includes('/auth/login') &&
      !original.url?.includes('/auth/register') &&
      !original.url?.includes('/auth/refresh') &&
      !original.url?.includes('/auth/me')
    ) {
      original._retry = true;
      if (!isRefreshing) {
        isRefreshing = true;
        try {
          await api.post('/auth/refresh');
          isRefreshing = false;
          return api(original);
        } catch {
          isRefreshing = false;
        }
      }
    }
    return Promise.reject(error);
  }
);

async function postChatFetch(payload: { conversationId?: string | null; message: string; fileIds: string[] }) {
  const csrf = getCsrfTokenFromCookie();
  return fetch(`${API_BASE_URL}/ai/chat`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
    },
    body: JSON.stringify({ ...payload, stream: true }),
  });
}

export async function streamChatRequest(
  payload: { conversationId?: string | null; message: string; fileIds: string[] },
  handlers: {
    onMeta?: (meta: { conversationId: string; sources: any[] }) => void;
    onDelta?: (text: string) => void;
    onDone?: (data: { message: any }) => void;
    onError?: (err: string) => void;
  }
) {
  let doneCalled = false;
  try {
    let res = await postChatFetch(payload);

    if (res.status === 401) {
      try {
        await api.post('/auth/refresh');
        res = await postChatFetch(payload);
      } catch {
        handlers.onError?.('Session expired. Please sign in again.');
        return;
      }
    }

    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      handlers.onError?.(errJson.error || `Request failed (${res.status})`);
      return;
    }

    const reader = res.body?.getReader();
    if (!reader) {
      handlers.onError?.('Streaming reader unavailable.');
      return;
    }

    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() || '';

      for (const block of blocks) {
        const line = block.trim();
        if (!line.startsWith('data: ')) continue;
        try {
          const parsed = JSON.parse(line.slice(6));
          if (parsed.type === 'meta') handlers.onMeta?.(parsed);
          else if (parsed.type === 'delta') handlers.onDelta?.(parsed.text);
          else if (parsed.type === 'done') {
            doneCalled = true;
            handlers.onDone?.(parsed);
          }
        } catch {
          // ignore partial JSON
        }
      }
    }

    if (!doneCalled) {
      handlers.onError?.('Stream ended before completion. Please try again.');
    }
  } catch (err: any) {
    if (!doneCalled) {
      handlers.onError?.(err?.message || 'Network error while streaming AI response.');
    }
  }
}
