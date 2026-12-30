import { db, type RecordRow } from './db';
import { openJSON, sealJSON } from '@/lib/crypto';
import { KIND_KEY, type Kind, type UserData } from '@/lib/types';
import type { Session } from './auth';

const pk = (userId: string, kind: Kind, id: string) => `${userId}|${kind}|${id}`;

export function emptyData(): UserData {
  return { categories: [], txns: [], budgets: [], plans: [], meals: [], events: [], notes: [], reviews: [] };
}

/** 로그인 시 한 번: 전체 복호화 → 메모리 */
export async function loadAll(s: Session): Promise<UserData> {
  const rows = await db.records.where('userId').equals(s.userId).toArray();
  const data = emptyData();
  // 병렬 복호화
  const items = await Promise.all(rows.map((r) => openJSON<{ id: string }>(s.key, r.data).then((v) => [r.kind, v] as const)));
  for (const [kind, v] of items) (data[KIND_KEY[kind]] as { id: string }[]).push(v);
  return data;
}

export async function putMany(s: Session, kind: Kind, items: { id: string }[]) {
  const rows: RecordRow[] = await Promise.all(
    items.map(async (it) => ({ pk: pk(s.userId, kind, it.id), userId: s.userId, kind, data: await sealJSON(s.key, it) })),
  );
  await db.records.bulkPut(rows);
}

export async function removeMany(s: Session, kind: Kind, ids: string[]) {
  await db.records.bulkDelete(ids.map((id) => pk(s.userId, kind, id)));
}

export async function replaceAll(s: Session, data: UserData) {
  const rows: RecordRow[] = [];
  for (const kind of Object.keys(KIND_KEY) as Kind[]) {
    for (const it of data[KIND_KEY[kind]] as { id: string }[]) {
      rows.push({ pk: pk(s.userId, kind, it.id), userId: s.userId, kind, data: await sealJSON(s.key, it) });
    }
  }
  await db.transaction('rw', db.records, async () => {
    await db.records.where('userId').equals(s.userId).delete();
    await db.records.bulkPut(rows);
  });
}
