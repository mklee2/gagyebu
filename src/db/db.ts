import Dexie, { type Table } from 'dexie';
import type { Kind } from '@/lib/types';
import type { Sealed } from '@/lib/crypto';

export interface UserRow {
  id: string;
  username: string; // 소문자 정규화
  displayName: string;
  salt: string;
  iterations: number;
  verifier: string;
  wrappedKey: Sealed; // 마스터 키 (비밀번호 파생 키로 암호화)
  createdAt: number;
  failedAttempts: number;
  lockedUntil: number;
}

export interface RecordRow {
  pk: string; // `${userId}|${kind}|${id}`
  userId: string;
  kind: Kind;
  data: Sealed;
}

export class GagyebuDB extends Dexie {
  users!: Table<UserRow, string>;
  records!: Table<RecordRow, string>;
  constructor(name = 'gagyebu') {
    super(name);
    this.version(1).stores({
      users: 'id, &username',
      records: 'pk, userId, [userId+kind]',
    });
  }
}

export const db = new GagyebuDB();
