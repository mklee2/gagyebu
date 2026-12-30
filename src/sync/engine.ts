import { db, type RecordRow } from '@/db/db';
import { AuthError, type Session } from '@/db/auth';
import { pkOf } from '@/db/repo';
import { derive, openBytes, openJSON, sealJSON, unb64, type Sealed } from '@/lib/crypto';
import type { Kind } from '@/lib/types';
import { api, SyncError, type Change } from './api';

/** 기기마다 따로 저장: 로그인 토큰과 서버에서 마지막으로 받은 위치 */
interface SyncMeta {
  enabled: boolean;
  token?: string;
  lastRev: number;
  lastSyncAt?: number;
}

const PUSH_BATCH = 200;
const PULL_BATCH = 500;

const metaKey = (userId: string) => `sync:${userId}`;

export function getMeta(userId: string): SyncMeta {
  try {
    const raw = localStorage.getItem(metaKey(userId));
    if (raw) return { enabled: false, lastRev: 0, ...JSON.parse(raw) };
  } catch {
    /* 손상된 값은 무시 */
  }
  return { enabled: false, lastRev: 0 };
}

export function setMeta(userId: string, m: SyncMeta) {
  localStorage.setItem(metaKey(userId), JSON.stringify(m));
}

/** 항목 ID를 서버에 그대로 보내지 않도록 해시한다 */
export async function sidOf(userId: string, kind: string, id: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(pkOf(userId, kind as Kind, id)));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** 저장된 토큰이 없으면 이 기기에 있는 검증값으로 다시 로그인한다 (비밀번호는 필요 없다) */
async function freshToken(userId: string): Promise<string> {
  const user = await db.users.get(userId);
  if (!user) throw new AuthError('이 기기에서 계정을 찾을 수 없어요.');
  const r = await api.login(user.username, user.verifier);
  setMeta(userId, { ...getMeta(userId), enabled: true, token: r.token });
  return r.token;
}

/** 토큰이 만료됐으면 한 번 새로 받아서 다시 시도한다 */
async function withToken<T>(userId: string, fn: (token: string) => Promise<T>): Promise<T> {
  const meta = getMeta(userId);
  const token = meta.token ?? (await freshToken(userId));
  try {
    return await fn(token);
  } catch (e) {
    if (e instanceof SyncError && e.status === 401) {
      const again = await freshToken(userId);
      return fn(again);
    }
    throw e;
  }
}

/** 동기화를 처음 켠다: 서버에 계정을 만들고, 이 기기의 모든 기록을 올릴 목록에 넣는다 */
export async function enableSync(s: Session) {
  const user = await db.users.get(s.userId);
  if (!user) throw new AuthError('이 기기에서 계정을 찾을 수 없어요.');
  try {
    await api.register({
      username: user.username,
      displayName: user.displayName,
      userId: user.id,
      salt: user.salt,
      iterations: user.iterations,
      verifier: user.verifier,
      wrappedKey: user.wrappedKey,
    });
  } catch (e) {
    if (!(e instanceof SyncError && e.status === 409)) throw e;
    // 이미 같은 계정이 있으면 이 기기의 검증값이 맞는지 확인하고 이어 쓴다
    await api.login(user.username, user.verifier).catch(() => {
      throw new AuthError('서버에 같은 아이디가 있어요. 그 계정의 비밀번호가 이 기기와 다를 수 있어요.');
    });
  }
  const records = await db.records.where('userId').equals(s.userId).toArray();
  const now = Date.now();
  await db.outbox.bulkPut(
    await Promise.all(
      records.map(async (r, i) => ({ pk: r.pk, userId: s.userId, kind: r.kind, id: await idFromPk(r), deleted: false, at: now * 1000 + i })),
    ),
  );
  setMeta(s.userId, { enabled: true, token: undefined, lastRev: 0 });
}

/** 비밀번호를 바꾼 뒤 서버의 검증값과 마스터 키 묶음을 새 것으로 바꾼다 (동기화를 켠 경우에만) */
export async function syncCredentials(userId: string) {
  const meta = getMeta(userId);
  if (!meta.enabled) return;
  const user = await db.users.get(userId);
  if (!user) return;
  await withToken(userId, (token) =>
    api.updateCredentials(token, { salt: user.salt, iterations: user.iterations, verifier: user.verifier, wrappedKey: user.wrappedKey }),
  );
}

export function disableSync(userId: string) {
  const m = getMeta(userId);
  setMeta(userId, { ...m, enabled: false, token: undefined });
}

async function idFromPk(r: RecordRow): Promise<string> {
  const parts = r.pk.split('|');
  return parts.slice(2).join('|');
}

/** 이 기기에 없는 계정이면 서버에서 가져온다. 비밀번호가 맞을 때만 저장한다. */
export async function pullAccount(username: string, password: string): Promise<string> {
  const uname = username.trim().toLowerCase();
  let pre: { salt: string; iterations: number };
  try {
    pre = await api.prelogin(uname);
  } catch (e) {
    if (e instanceof SyncError && e.status === 404) throw new AuthError('아이디 또는 비밀번호가 올바르지 않아요.');
    throw e;
  }
  const { verifier, kek } = await derive(password, unb64(pre.salt), pre.iterations);
  let r: Awaited<ReturnType<typeof api.login>>;
  try {
    r = await api.login(uname, verifier);
  } catch (e) {
    if (e instanceof SyncError && e.status === 401) throw new AuthError('아이디 또는 비밀번호가 올바르지 않아요.');
    throw e;
  }
  // 마스터 키가 이 비밀번호로 열리는지 확인한 뒤에만 저장
  await openBytes(kek, r.wrappedKey).catch(() => {
    throw new AuthError('아이디 또는 비밀번호가 올바르지 않아요.');
  });
  const existing = await db.users.get(r.userId);
  if (existing) {
    // 다른 기기에서 비밀번호를 바꾼 경우: 이 비밀번호가 맞으니 검증값과 마스터 키 묶음을 새 것으로 바꾼다
    await db.users.update(r.userId, { salt: r.salt, iterations: r.iterations, verifier, wrappedKey: r.wrappedKey, failedAttempts: 0, lockedUntil: 0 });
  } else {
    await db.users.add({
      id: r.userId,
      username: uname,
      displayName: r.displayName,
      salt: r.salt,
      iterations: r.iterations,
      verifier,
      wrappedKey: r.wrappedKey,
      createdAt: Date.now(),
      failedAttempts: 0,
      lockedUntil: 0,
    });
  }
  setMeta(r.userId, { enabled: true, token: r.token, lastRev: 0 });
  return r.userId;
}

/** 아직 서버에 올리지 않은 변경을 보낸다. 성공한 항목만 목록에서 뺀다. */
async function pushPending(s: Session): Promise<number> {
  const rows = await db.outbox.where('userId').equals(s.userId).limit(PUSH_BATCH).toArray();
  if (rows.length === 0) return 0;
  const changes: Change[] = [];
  for (const r of rows) {
    const sid = await sidOf(s.userId, r.kind, r.id);
    const rec = r.deleted ? undefined : await db.records.get(r.pk);
    if (rec) {
      changes.push({ sid, kind: r.kind, deleted: false, data: JSON.stringify(rec.data) });
    } else {
      // 삭제 표시: 나중에 받는 기기가 어떤 항목인지 알 수 있도록 ID만 암호화해서 보낸다
      const tomb: Sealed = await sealJSON(s.key, { id: r.id });
      changes.push({ sid, kind: r.kind, deleted: true, data: JSON.stringify(tomb) });
    }
  }
  await withToken(s.userId, (token) => api.push(token, changes));
  await db.transaction('rw', db.outbox, async () => {
    for (const r of rows) {
      const cur = await db.outbox.get(r.pk);
      if (cur && cur.at === r.at) await db.outbox.delete(r.pk);
    }
  });
  return rows.length;
}

/** 서버의 변경을 받아 이 기기에 반영한다. 아직 보내지 않은 로컬 변경이 있는 항목은 건너뛴다. */
async function pullChanges(s: Session, since: number): Promise<{ cursor: number; applied: number }> {
  let cursor = since;
  let applied = 0;
  for (;;) {
    const page = await withToken(s.userId, (token) => api.pull(token, cursor, PULL_BATCH));
    for (const c of page.changes) {
      cursor = Math.max(cursor, c.rev);
      if (!c.data) continue;
      const sealed = JSON.parse(c.data) as Sealed;
      const payload = await openJSON<{ id: string }>(s.key, sealed);
      const pk = pkOf(s.userId, c.kind as Kind, payload.id);
      if (await db.outbox.get(pk)) continue; // 로컬 변경이 우선 (다음 push에서 올라감)
      if (c.deleted) await db.records.delete(pk);
      else await db.records.put({ pk, userId: s.userId, kind: c.kind as Kind, data: sealed });
      applied++;
    }
    if (!page.hasMore) break;
  }
  return { cursor, applied };
}

/** 한 번 동기화: 보내기 → 받기. 받은 변경이 있으면 개수를 돌려준다. */
export async function runSync(s: Session): Promise<number> {
  const meta = getMeta(s.userId);
  if (!meta.enabled) return 0;
  for (let i = 0; i < 20; i++) {
    if ((await pushPending(s)) === 0) break;
  }
  const { cursor, applied } = await pullChanges(s, meta.lastRev);
  setMeta(s.userId, { ...getMeta(s.userId), lastRev: cursor, lastSyncAt: Date.now() });
  return applied;
}
