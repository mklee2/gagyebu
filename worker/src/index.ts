/**
 * 우리집 가계부 동기화 서버 (Cloudflare Worker + D1)
 *
 * 서버가 아는 것: 아이디, 표시 이름, 비밀번호 검증값(기기에서 PBKDF2로 만든 값), 암호화된 마스터 키,
 *                  항목 ID의 해시, 종류, 암호화된 데이터 덩어리.
 * 서버가 모르는 것: 비밀번호, 마스터 키, 금액·메모·항목 이름 등 실제 내용.
 */

export interface Env {
  DB: D1Database;
  ALLOWED_ORIGINS: string;
}

const DAY_MS = 86_400_000;
const SESSION_MS = 90 * DAY_MS;
const MAX_CHANGES_PER_PUSH = 200;
const MAX_DATA_CHARS = 64 * 1024;
const PULL_LIMIT_MAX = 500;
const KINDS = new Set(['category', 'txn', 'budget', 'plan', 'meal', 'event', 'note', 'review', 'weekHighlight', 'roadmap', 'moneyPlan', 'yearNote']);

type Json = Record<string, unknown>;

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const cors = corsHeaders(req, env);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    try {
      const res = await route(req, env, new URL(req.url));
      for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
      return res;
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status, cors);
      console.error(e);
      return json({ error: '서버 오류가 발생했어요.' }, 500, cors);
    }
  },
};

async function route(req: Request, env: Env, url: URL): Promise<Response> {
  const p = url.pathname;
  const m = req.method;

  if (p === '/api/prelogin' && m === 'GET') {
    const username = normalizeUsername(url.searchParams.get('username') ?? '');
    const row = await env.DB.prepare('SELECT salt, iterations FROM accounts WHERE username = ?').bind(username).first<{ salt: string; iterations: number }>();
    if (!row) throw new HttpError(404, '서버에서 계정을 찾을 수 없어요.');
    return json({ salt: row.salt, iterations: row.iterations });
  }

  if (p === '/api/register' && m === 'POST') {
    const b = await readBody(req);
    const username = normalizeUsername(str(b.username, 'username', 20));
    if (!/^[a-z0-9가-힣_.-]{2,20}$/.test(username)) throw new HttpError(400, '아이디 형식이 올바르지 않아요.');
    const displayName = str(b.displayName, 'displayName', 40);
    const userId = str(b.userId, 'userId', 64);
    const salt = str(b.salt, 'salt', 64);
    const iterations = int(b.iterations, 'iterations', 100_000, 2_000_000);
    const verifier = str(b.verifier, 'verifier', 200);
    const wrapped = JSON.stringify(validSealed(b.wrappedKey));
    try {
      await env.DB.prepare(
        'INSERT INTO accounts (user_id, username, display_name, salt, iterations, verifier, wrapped_key, rev, failed, locked_until, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, 0, ?)',
      ).bind(userId, username, displayName, salt, iterations, verifier, wrapped, Date.now()).run();
    } catch (e) {
      if (String(e).includes('UNIQUE')) throw new HttpError(409, '서버에 이미 같은 아이디가 있어요.');
      throw e;
    }
    return json({ userId }, 201);
  }

  if (p === '/api/login' && m === 'POST') {
    const b = await readBody(req);
    const username = normalizeUsername(str(b.username, 'username', 20));
    const verifier = str(b.verifier, 'verifier', 200);
    const acc = await env.DB.prepare(
      'SELECT user_id, display_name, salt, iterations, verifier, wrapped_key, failed, locked_until FROM accounts WHERE username = ?',
    ).bind(username).first<{ user_id: string; display_name: string; salt: string; iterations: number; verifier: string; wrapped_key: string; failed: number; locked_until: number }>();
    const now = Date.now();
    if (!acc) throw new HttpError(401, '아이디 또는 비밀번호가 올바르지 않아요.');
    if (acc.locked_until > now) {
      throw new HttpError(429, `로그인 시도가 너무 많아요. ${Math.ceil((acc.locked_until - now) / 1000)}초 후에 다시 시도해 주세요.`);
    }
    if (!safeEqual(verifier, acc.verifier)) {
      const fails = acc.failed + 1;
      const ms = lockMs(fails);
      await env.DB.prepare('UPDATE accounts SET failed = ?, locked_until = ? WHERE user_id = ?').bind(fails, ms ? now + ms : 0, acc.user_id).run();
      throw new HttpError(401, '아이디 또는 비밀번호가 올바르지 않아요.');
    }
    await env.DB.prepare('UPDATE accounts SET failed = 0, locked_until = 0 WHERE user_id = ?').bind(acc.user_id).run();
    const token = randomToken();
    await env.DB.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').bind(await sha256Hex(token), acc.user_id, now + SESSION_MS).run();
    return json({
      token,
      userId: acc.user_id,
      displayName: acc.display_name,
      salt: acc.salt,
      iterations: acc.iterations,
      wrappedKey: JSON.parse(acc.wrapped_key),
    });
  }

  if (p === '/api/credentials' && m === 'POST') {
    // 비밀번호를 바꾸면 서버의 검증값과 마스터 키 묶음도 바뀌어야 다른 기기에서 로그인할 수 있다
    const uid = await requireUser(req, env);
    const b = await readBody(req);
    const salt = str(b.salt, 'salt', 64);
    const iterations = int(b.iterations, 'iterations', 100_000, 2_000_000);
    const verifier = str(b.verifier, 'verifier', 200);
    const wrapped = JSON.stringify(validSealed(b.wrappedKey));
    await env.DB.prepare('UPDATE accounts SET salt = ?, iterations = ?, verifier = ?, wrapped_key = ?, failed = 0, locked_until = 0 WHERE user_id = ?')
      .bind(salt, iterations, verifier, wrapped, uid).run();
    return json({ ok: true });
  }

  if (p === '/api/push' && m === 'POST') {
    const uid = await requireUser(req, env);
    const b = await readBody(req);
    if (!Array.isArray(b.changes) || b.changes.length > MAX_CHANGES_PER_PUSH) throw new HttpError(400, '변경 목록이 올바르지 않아요.');
    const changes = b.changes.map((raw) => {
      const c = raw as Json;
      const kind = str(c.kind, 'kind', 20);
      if (!KINDS.has(kind)) throw new HttpError(400, '알 수 없는 종류가 있어요.');
      const data = str(c.data, 'data', MAX_DATA_CHARS);
      return { sid: str(c.sid, 'sid', 128), kind, deleted: c.deleted === true ? 1 : 0, data };
    });
    if (changes.length === 0) {
      const cur = await env.DB.prepare('SELECT rev FROM accounts WHERE user_id = ?').bind(uid).first<{ rev: number }>();
      return json({ rev: cur?.rev ?? 0 });
    }
    // 변경마다 고유한 rev를 주어야 pull 커서가 빠지지 않는다.
    const end = await env.DB.prepare('UPDATE accounts SET rev = rev + ? WHERE user_id = ? RETURNING rev').bind(changes.length, uid).first<{ rev: number }>();
    if (!end) throw new HttpError(404, '계정을 찾을 수 없어요.');
    const start = end.rev - changes.length + 1;
    for (let i = 0; i < changes.length; i += 50) {
      await env.DB.batch(
        changes.slice(i, i + 50).map((c, j) =>
          env.DB.prepare(
            `INSERT INTO records (user_id, sid, kind, rev, deleted, data) VALUES (?, ?, ?, ?, ?, ?)
             ON CONFLICT (user_id, sid) DO UPDATE SET kind = excluded.kind, rev = excluded.rev, deleted = excluded.deleted, data = excluded.data`,
          ).bind(uid, c.sid, c.kind, start + i + j, c.deleted, c.data),
        ),
      );
    }
    return json({ rev: end.rev });
  }

  if (p === '/api/pull' && m === 'GET') {
    const uid = await requireUser(req, env);
    const since = Math.max(0, Math.floor(Number(url.searchParams.get('since') ?? 0)) || 0);
    const limit = Math.min(PULL_LIMIT_MAX, Math.max(1, Math.floor(Number(url.searchParams.get('limit') ?? PULL_LIMIT_MAX)) || PULL_LIMIT_MAX));
    const rows = await env.DB.prepare(
      'SELECT sid, kind, rev, deleted, data FROM records WHERE user_id = ? AND rev > ? ORDER BY rev LIMIT ?',
    ).bind(uid, since, limit).all<{ sid: string; kind: string; rev: number; deleted: number; data: string | null }>();
    const changes = rows.results.map((r) => ({ sid: r.sid, kind: r.kind, rev: r.rev, deleted: r.deleted === 1, data: r.data }));
    return json({ changes, hasMore: changes.length === limit });
  }

  throw new HttpError(404, '없는 경로예요.');
}

async function requireUser(req: Request, env: Env): Promise<string> {
  const m = /^Bearer (.+)$/.exec(req.headers.get('authorization') ?? '');
  if (!m) throw new HttpError(401, '로그인이 필요해요.');
  const row = await env.DB.prepare('SELECT user_id, expires_at FROM sessions WHERE token_hash = ?').bind(await sha256Hex(m[1])).first<{ user_id: string; expires_at: number }>();
  if (!row || row.expires_at < Date.now()) throw new HttpError(401, '로그인이 만료됐어요. 다시 로그인해 주세요.');
  return row.user_id;
}

function corsHeaders(req: Request, env: Env): Record<string, string> {
  const origin = req.headers.get('Origin') ?? '';
  const allowed = env.ALLOWED_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean);
  if (!allowed.includes(origin)) return {};
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'content-type, authorization',
    Vary: 'Origin',
  };
}

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...headers } });
}

async function readBody(req: Request): Promise<Json> {
  try {
    const v = await req.json();
    if (v && typeof v === 'object' && !Array.isArray(v)) return v as Json;
  } catch {
    /* fallthrough */
  }
  throw new HttpError(400, '요청 형식이 올바르지 않아요.');
}

function str(v: unknown, name: string, max: number): string {
  if (typeof v !== 'string' || v.length === 0 || v.length > max) throw new HttpError(400, `${name} 값이 올바르지 않아요.`);
  return v;
}

function int(v: unknown, name: string, min: number, max: number): number {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) throw new HttpError(400, `${name} 값이 올바르지 않아요.`);
  return v;
}

function validSealed(v: unknown): { iv: string; ct: string } {
  const o = v as Json;
  return { iv: str(o?.iv, 'wrappedKey.iv', 64), ct: str(o?.ct, 'wrappedKey.ct', 512) };
}

function normalizeUsername(u: string): string {
  return u.trim().toLowerCase();
}

/** 5회 이상 실패하면 30초부터 두 배씩 잠금 (최대 15분) */
function lockMs(fails: number): number {
  if (fails < 5) return 0;
  return Math.min(30_000 * 2 ** (fails - 5), 15 * 60_000);
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function randomToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function sha256Hex(s: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
