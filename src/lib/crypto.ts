/**
 * 비밀번호 → PBKDF2-SHA256 로 두 개의 키를 파생:
 *  - 검증용 해시 (저장)
 *  - AES-GCM 데이터 키 (저장하지 않음, 로그인 중 메모리에만)
 * 데이터 키는 무작위 "마스터 키"를 감싸는(wrap) 데에만 쓰여 비밀번호 변경 시 전체 재암호화가 필요 없다.
 */
export const PBKDF2_ITERATIONS = 600_000;
const enc = new TextEncoder();
const dec = new TextDecoder();

export function randomBytes(n: number): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(n));
}
export function b64(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s);
}
export function unb64(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function pbkdf2Bits(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const base = await crypto.subtle.importKey('raw', enc.encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations }, base, 512);
  return new Uint8Array(bits);
}

export interface PasswordDerivation {
  verifier: string; // b64 (앞 256비트)
  kek: CryptoKey; // 뒤 256비트 → 마스터 키 wrap 용
}

export async function derive(password: string, salt: Uint8Array, iterations = PBKDF2_ITERATIONS): Promise<PasswordDerivation> {
  const bits = await pbkdf2Bits(password, salt, iterations);
  const verifier = b64(bits.slice(0, 32));
  const kek = await crypto.subtle.importKey('raw', bits.slice(32, 64), 'AES-GCM', false, ['encrypt', 'decrypt']);
  return { verifier, kek };
}

/** 상수 시간 비교 */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export async function newMasterKey(): Promise<{ key: CryptoKey; raw: Uint8Array }> {
  const raw = randomBytes(32);
  const key = await crypto.subtle.importKey('raw', raw as BufferSource, 'AES-GCM', false, ['encrypt', 'decrypt']);
  return { key, raw };
}
export async function importMasterKey(raw: Uint8Array): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', raw as BufferSource, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export interface Sealed { iv: string; ct: string }

export async function sealBytes(key: CryptoKey, data: Uint8Array): Promise<Sealed> {
  const iv = randomBytes(12);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv as BufferSource }, key, data as BufferSource);
  return { iv: b64(iv), ct: b64(ct) };
}
export async function openBytes(key: CryptoKey, s: Sealed): Promise<Uint8Array> {
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(s.iv) }, key, unb64(s.ct));
  return new Uint8Array(pt);
}
export async function sealJSON(key: CryptoKey, value: unknown): Promise<Sealed> {
  return sealBytes(key, enc.encode(JSON.stringify(value)));
}
export async function openJSON<T>(key: CryptoKey, s: Sealed): Promise<T> {
  return JSON.parse(dec.decode(await openBytes(key, s))) as T;
}
