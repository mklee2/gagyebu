/** 동기화 서버 호출. 서버 주소는 빌드 때 VITE_SYNC_URL로 정한다. */
const BASE = ((import.meta.env.VITE_SYNC_URL as string | undefined) ?? '').replace(/\/$/, '');

export class SyncError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const syncConfigured = () => BASE.length > 0;

export interface Change {
  sid: string;
  kind: string;
  deleted: boolean;
  data: string; // 암호화된 JSON 문자열
}

export interface PulledChange {
  sid: string;
  kind: string;
  rev: number;
  deleted: boolean;
  data: string | null;
}

async function call<T>(method: 'GET' | 'POST', path: string, opts: { body?: unknown; token?: string } = {}): Promise<T> {
  if (!BASE) throw new SyncError(0, '동기화 서버 주소가 설정되지 않았어요.');
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) headers['content-type'] = 'application/json';
  if (opts.token) headers.authorization = `Bearer ${opts.token}`;
  let res: Response;
  try {
    res = await fetch(BASE + path, { method, headers, body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined });
  } catch {
    throw new SyncError(0, '서버에 연결할 수 없어요. 인터넷 연결을 확인해 주세요.');
  }
  const json = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) throw new SyncError(res.status, json.error ?? '서버 오류가 발생했어요.');
  return json;
}

export const api = {
  prelogin: (username: string) => call<{ salt: string; iterations: number }>('GET', `/api/prelogin?username=${encodeURIComponent(username)}`),
  register: (body: { username: string; displayName: string; userId: string; salt: string; iterations: number; verifier: string; wrappedKey: { iv: string; ct: string } }) =>
    call<{ userId: string }>('POST', '/api/register', { body }),
  login: (username: string, verifier: string) =>
    call<{ token: string; userId: string; displayName: string; salt: string; iterations: number; wrappedKey: { iv: string; ct: string } }>('POST', '/api/login', {
      body: { username, verifier },
    }),
  updateCredentials: (token: string, body: { salt: string; iterations: number; verifier: string; wrappedKey: { iv: string; ct: string } }) =>
    call<{ ok: boolean }>('POST', '/api/credentials', { token, body }),
  push: (token: string, changes: Change[]) => call<{ rev: number }>('POST', '/api/push', { token, body: { changes } }),
  pull: (token: string, since: number, limit = 500) =>
    call<{ changes: PulledChange[]; hasMore: boolean }>('GET', `/api/pull?since=${since}&limit=${limit}`, { token }),
};
