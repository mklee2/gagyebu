import { db, type OutboxRow, type RecordRow } from './db';
import { openJSON, sealJSON } from '@/lib/crypto';
import { KIND_KEY, type Kind, type UserData } from '@/lib/types';
import type { Session } from './auth';

export const pkOf = (userId: string, kind: Kind, id: string) => `${userId}|${kind}|${id}`;

/** 같은 밀리초 안에서도 순서가 유지되도록 증가하는 값 */
let seq = 0;
const nextAt = () => Date.now() * 1000 + (seq++ % 1000);

export function emptyData(): UserData {
  return { categories: [], txns: [], budgets: [], plans: [], meals: [], events: [], notes: [], reviews: [], weekHighlights: [], roadmaps: [], moneyPlans: [], yearNotes: [] };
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
    items.map(async (it) => ({ pk: pkOf(s.userId, kind, it.id), userId: s.userId, kind, data: await sealJSON(s.key, it) })),
  );
  const pending: OutboxRow[] = items.map((it) => ({ pk: pkOf(s.userId, kind, it.id), userId: s.userId, kind, id: it.id, deleted: false, at: nextAt() }));
  await db.transaction('rw', db.records, db.outbox, async () => {
    await db.records.bulkPut(rows);
    await db.outbox.bulkPut(pending);
  });
}

export async function removeMany(s: Session, kind: Kind, ids: string[]) {
  const pending: OutboxRow[] = ids.map((id) => ({ pk: pkOf(s.userId, kind, id), userId: s.userId, kind, id, deleted: true, at: nextAt() }));
  await db.transaction('rw', db.records, db.outbox, async () => {
    await db.records.bulkDelete(ids.map((id) => pkOf(s.userId, kind, id)));
    await db.outbox.bulkPut(pending);
  });
}

export async function replaceAll(s: Session, data: UserData) {
  const rows: RecordRow[] = [];
  const pending: OutboxRow[] = [];
  const keep = new Set<string>();
  for (const kind of Object.keys(KIND_KEY) as Kind[]) {
    for (const it of data[KIND_KEY[kind]] as { id: string }[]) {
      const pk = pkOf(s.userId, kind, it.id);
      keep.add(pk);
      rows.push({ pk, userId: s.userId, kind, data: await sealJSON(s.key, it) });
      pending.push({ pk, userId: s.userId, kind, id: it.id, deleted: false, at: nextAt() });
    }
  }
  await db.transaction('rw', db.records, db.outbox, async () => {
    const old = await db.records.where('userId').equals(s.userId).primaryKeys();
    // 이번에 빠진 항목은 서버에서도 지운다
    for (const pk of old) {
      if (keep.has(pk)) continue;
      const [, kind, ...rest] = pk.split('|');
      pending.push({ pk, userId: s.userId, kind: kind as Kind, id: rest.join('|'), deleted: true, at: nextAt() });
    }
    await db.records.where('userId').equals(s.userId).delete();
    await db.records.bulkPut(rows);
    await db.outbox.bulkPut(pending);
  });
}
