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

/** 서버로 아직 올리지 않은 변경 (기기 간 동기화용) */
export interface OutboxRow {
  pk: string; // records와 같은 키
  userId: string;
  kind: Kind;
  id: string;
  deleted: boolean;
  at: number; // 변경 순서 (보낸 뒤 같은 항목이 다시 바뀌었는지 확인용)
}

export class GagyebuDB extends Dexie {
  users!: Table<UserRow, string>;
  records!: Table<RecordRow, string>;
  outbox!: Table<OutboxRow, string>;
  constructor(name = 'gagyebu') {
    super(name);
    this.version(1).stores({
      users: 'id, &username',
      records: 'pk, userId, [userId+kind]',
    });
    this.version(2).stores({
      outbox: 'pk, userId',
    });
  }
}

export const db = new GagyebuDB();
