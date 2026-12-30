import { db, type UserRow } from './db';

/** 동기화 모듈과의 순환 참조를 피하려고 늦게 불러온다 */
async function syncCredentialsHook(userId: string) {
  const { syncCredentials } = await import('@/sync/engine');
  await syncCredentials(userId);
}
import { derive, importMasterKey, newMasterKey, openBytes, randomBytes, safeEqual, sealBytes, b64, unb64, PBKDF2_ITERATIONS } from '@/lib/crypto';

export interface Session {
  userId: string;
  username: string;
  displayName: string;
  key: CryptoKey; // 마스터 데이터 키 (메모리에만)
}

export class AuthError extends Error {}
/** 이 기기에 해당 아이디가 없을 때 (서버에서 가져올 수 있다) */
export class NoLocalUserError extends AuthError {}
/** 잠금 중일 때 */
export class LockedError extends AuthError {}

const USERNAME_RE = /^[a-z0-9가-힣_.-]{2,20}$/;
export function validateUsername(u: string): string | null {
  const n = u.trim().toLowerCase();
  if (!USERNAME_RE.test(n)) return '아이디는 2~20자의 영문 소문자, 숫자, 한글, _ . - 만 사용할 수 있어요.';
  return null;
}
export function validatePassword(p: string): string | null {
  if (p.length < 8) return '비밀번호는 8자 이상이어야 해요.';
  if (!/[A-Za-z가-힣]/.test(p) || !/\d/.test(p)) return '비밀번호에 문자와 숫자를 모두 포함해 주세요.';
  return null;
}

export async function hasAnyUser() {
  return (await db.users.count()) > 0;
}

export async function signUp(username: string, password: string, displayName?: string): Promise<Session> {
  const err = validateUsername(username) ?? validatePassword(password);
  if (err) throw new AuthError(err);
  const uname = username.trim().toLowerCase();
  if (await db.users.where('username').equals(uname).first()) throw new AuthError('이미 사용 중인 아이디예요.');
  const salt = randomBytes(16);
  const { verifier, kek } = await derive(password, salt);
  const { key, raw } = await newMasterKey();
  const wrappedKey = await sealBytes(kek, raw);
  const user: UserRow = {
    id: crypto.randomUUID(),
    username: uname,
    displayName: displayName?.trim() || username.trim(),
    salt: b64(salt),
    iterations: PBKDF2_ITERATIONS,
    verifier,
    wrappedKey,
    createdAt: Date.now(),
    failedAttempts: 0,
    lockedUntil: 0,
  };
  await db.users.add(user);
  return { userId: user.id, username: user.username, displayName: user.displayName, key };
}

/** 5회 이상 실패하면 30초부터 두 배씩 잠금 (최대 15분) */
function lockMs(fails: number) {
  if (fails < 5) return 0;
  return Math.min(30_000 * 2 ** (fails - 5), 15 * 60_000);
}

async function deviceKey(): Promise<CryptoKey> {
  const row = await db.device.get('device');
  if (row) return row.key;
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  await db.device.put({ id: 'device', key });
  return key;
}

/** 로그인 유지를 켜면 마스터 키를 이 기기 보호 키로 감싸 저장한다 */
async function rememberDevice(userId: string, raw: Uint8Array) {
  const dk = await deviceKey();
  await db.remembered.put({ userId, sealed: await sealBytes(dk, raw) });
}

/** 이 기기에 저장된 로그인을 복원한다. 없거나 풀 수 없으면 null */
export async function restoreRemembered(): Promise<Session | null> {
  const row = await db.remembered.toCollection().first();
  if (!row) return null;
  const user = await db.users.get(row.userId);
  const dk = (await db.device.get('device'))?.key;
  if (!user || !dk) {
    await db.remembered.clear();
    return null;
  }
  try {
    const raw = await openBytes(dk, row.sealed);
    return { userId: user.id, username: user.username, displayName: user.displayName, key: await importMasterKey(raw) };
  } catch {
    await db.remembered.clear();
    return null;
  }
}

/** 저장된 로그인을 지운다 (명시적 로그아웃, 계정 삭제, 로그인 유지 해제) */
export async function forgetRemembered() {
  await db.remembered.clear();
}

export async function signIn(username: string, password: string, remember = false): Promise<Session> {
  const uname = username.trim().toLowerCase();
  const user = await db.users.where('username').equals(uname).first();
  if (!user) {
    // 사용자 존재 여부 노출 방지용 더미 연산
    await derive(password, randomBytes(16));
    throw new NoLocalUserError('이 기기에 없는 아이디예요.');
  }
  if (user.lockedUntil > Date.now()) {
    const sec = Math.ceil((user.lockedUntil - Date.now()) / 1000);
    throw new LockedError(`로그인 시도가 너무 많아요. ${sec}초 후에 다시 시도해 주세요.`);
  }
  const { verifier, kek } = await derive(password, unb64(user.salt), user.iterations);
  if (!safeEqual(verifier, user.verifier)) {
    const fails = user.failedAttempts + 1;
    const ms = lockMs(fails);
    await db.users.update(user.id, { failedAttempts: fails, lockedUntil: ms ? Date.now() + ms : 0 });
    throw new AuthError(
      ms ? `비밀번호를 ${fails}회 틀렸어요. ${Math.ceil(ms / 1000)}초 동안 잠깁니다.` : '아이디 또는 비밀번호가 올바르지 않아요.',
    );
  }
  const raw = await openBytes(kek, user.wrappedKey);
  const key = await importMasterKey(raw);
  if (user.failedAttempts) await db.users.update(user.id, { failedAttempts: 0, lockedUntil: 0 });
  if (remember) await rememberDevice(user.id, raw);
  else await forgetRemembered();
  return { userId: user.id, username: user.username, displayName: user.displayName, key };
}

export async function changePassword(userId: string, oldPw: string, newPw: string) {
  const err = validatePassword(newPw);
  if (err) throw new AuthError(err);
  const user = await db.users.get(userId);
  if (!user) throw new AuthError('사용자를 찾을 수 없어요.');
  const { verifier, kek } = await derive(oldPw, unb64(user.salt), user.iterations);
  if (!safeEqual(verifier, user.verifier)) throw new AuthError('현재 비밀번호가 올바르지 않아요.');
  const raw = await openBytes(kek, user.wrappedKey);
  const salt = randomBytes(16);
  const next = await derive(newPw, salt);
  await db.users.update(userId, {
    salt: b64(salt),
    iterations: PBKDF2_ITERATIONS,
    verifier: next.verifier,
    wrappedKey: await sealBytes(next.kek, raw),
  });
  // 동기화를 켰다면 서버에도 새 정보를 올린다 (실패해도 로컬 변경은 유지)
  await syncCredentialsHook(userId).catch((e) => console.error('credentials sync failed', e));
}

export async function deleteAccount(userId: string, password: string) {
  const user = await db.users.get(userId);
  if (!user) return;
  const { verifier } = await derive(password, unb64(user.salt), user.iterations);
  if (!safeEqual(verifier, user.verifier)) throw new AuthError('비밀번호가 올바르지 않아요.');
  await forgetRemembered();
  await db.transaction('rw', db.users, db.records, db.outbox, async () => {
    await db.records.where('userId').equals(userId).delete();
    await db.outbox.where('userId').equals(userId).delete();
    await db.users.delete(userId);
  });
}
