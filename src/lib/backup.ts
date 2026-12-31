import { b64, derive, openJSON, randomBytes, sealJSON, unb64, PBKDF2_ITERATIONS, type Sealed } from './crypto';
import type { UserData } from './types';
import { assertWon } from './money';

export interface BackupFile {
  app: 'gagyebu';
  version: 1;
  createdAt: string;
  salt: string;
  iterations: number;
  payload: Sealed;
}

export async function makeBackup(data: UserData, password: string): Promise<BackupFile> {
  const salt = randomBytes(16);
  const { kek } = await derive(password, salt);
  return { app: 'gagyebu', version: 1, createdAt: new Date().toISOString(), salt: b64(salt), iterations: PBKDF2_ITERATIONS, payload: await sealJSON(kek, data) };
}

export async function readBackup(text: string, password: string): Promise<UserData> {
  let f: BackupFile;
  try {
    f = JSON.parse(text);
  } catch {
    throw new Error('백업 파일 형식이 올바르지 않아요.');
  }
  if (f.app !== 'gagyebu' || !f.payload) throw new Error('가계부 백업 파일이 아니에요.');
  const { kek } = await derive(password, unb64(f.salt), f.iterations);
  let data: UserData;
  try {
    data = await openJSON<UserData>(kek, f.payload);
  } catch {
    throw new Error('비밀번호가 맞지 않거나 파일이 손상되었어요.');
  }
  for (const t of data.txns) assertWon(t.amount);
  for (const b of data.budgets) assertWon(b.amount);
  for (const p of data.plans) assertWon(p.amount);
  // 옛 백업에는 notes가 없을 수 있다
  data.notes = data.notes ?? [];
  data.reviews = data.reviews ?? [];
  data.weekHighlights = data.weekHighlights ?? [];
  data.roadmaps = data.roadmaps ?? [];
  data.moneyPlans = data.moneyPlans ?? [];
  data.yearNotes = data.yearNotes ?? [];
  return data;
}

/** id 기준 병합 (같은 id는 백업 쪽으로 덮어씀) */
export function mergeData(a: UserData, b: UserData): UserData {
  const m = <T extends { id: string }>(x: T[], y: T[]) => {
    const map = new Map(x.map((i) => [i.id, i]));
    for (const i of y) map.set(i.id, i);
    return [...map.values()];
  };
  return {
    categories: m(a.categories, b.categories),
    txns: m(a.txns, b.txns),
    budgets: m(a.budgets, b.budgets),
    plans: m(a.plans, b.plans),
    meals: m(a.meals, b.meals),
    events: m(a.events, b.events),
    notes: m(a.notes ?? [], b.notes ?? []),
    reviews: m(a.reviews ?? [], b.reviews ?? []),
    weekHighlights: m(a.weekHighlights ?? [], b.weekHighlights ?? []),
    roadmaps: m(a.roadmaps ?? [], b.roadmaps ?? []),
    moneyPlans: m(a.moneyPlans ?? [], b.moneyPlans ?? []),
    yearNotes: m(a.yearNotes ?? [], b.yearNotes ?? []),
  };
}

export function download(filename: string, text: string, mime = 'application/json') {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
