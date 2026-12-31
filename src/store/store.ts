import { create } from 'zustand';
import type { Session } from '@/db/auth';
import { emptyData, loadAll, putMany, removeMany, replaceAll } from '@/db/repo';
import { defaultCategories } from '@/lib/defaults';
import type { Budget, Category, DayEvent, Kind, Meal, MonthNote, MonthReview, Plan, Txn, UserData, WeekHighlight, Roadmap, MoneyPlan, YearNote } from '@/lib/types';
import { KIND_KEY } from '@/lib/types';
import { toast } from 'sonner';
import { useUI } from './ui';
import { today, weekStart, ymOf } from '@/lib/date';

type Item = { id: string };

interface State {
  session: Session | null;
  data: UserData;
  loading: boolean;
  login(s: Session): Promise<void>;
  logout(): void;
  upsert<K extends Kind>(kind: K, items: KindItem<K>[]): void;
  remove(kind: Kind, ids: string[]): void;
  replace(data: UserData): Promise<void>;
}

export type KindItem<K extends Kind> = K extends 'category' ? Category : K extends 'txn' ? Txn : K extends 'budget' ? Budget : K extends 'plan' ? Plan : K extends 'meal' ? Meal : K extends 'note' ? MonthNote : K extends 'review' ? MonthReview : K extends 'weekHighlight' ? WeekHighlight : K extends 'roadmap' ? Roadmap : K extends 'moneyPlan' ? MoneyPlan : K extends 'yearNote' ? YearNote : DayEvent;

/** 저장 큐: 메모리는 즉시 반영, 암호화 저장은 순서대로 비동기 처리 */
let queue: Promise<unknown> = Promise.resolve();
function persist(fn: () => Promise<unknown>) {
  queue = queue.then(fn).catch((e) => {
    console.error(e);
    toast.error('저장 중 오류가 발생했어요. 새로고침 후 다시 시도해 주세요.');
  });
  return queue;
}
export function flush() {
  return queue;
}

export const useStore = create<State>((set, get) => ({
  session: null,
  data: emptyData(),
  loading: false,
  async login(s) {
    set({ loading: true, session: s });
    const data = await loadAll(s);
    if (data.categories.length === 0) {
      data.categories = defaultCategories();
      await putMany(s, 'category', data.categories);
    }
    set({ data, loading: false });
  },
  logout() {
    set({ session: null, data: emptyData() });
    useUI.setState({ month: ymOf(today()), week: weekStart(today()) });
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  },
  upsert(kind, items) {
    const s = get().session;
    if (!s || items.length === 0) return;
    const key = KIND_KEY[kind];
    const list = get().data[key] as Item[];
    const byId = new Map(list.map((x, i) => [x.id, i]));
    const next = list.slice();
    for (const it of items as Item[]) {
      const i = byId.get(it.id);
      if (i === undefined) next.push(it);
      else next[i] = it;
    }
    set({ data: { ...get().data, [key]: next } });
    persist(() => putMany(s, kind, items as Item[]));
  },
  remove(kind, ids) {
    const s = get().session;
    if (!s || ids.length === 0) return;
    const key = KIND_KEY[kind];
    const del = new Set(ids);
    set({ data: { ...get().data, [key]: (get().data[key] as Item[]).filter((x) => !del.has(x.id)) } });
    persist(() => removeMany(s, kind, ids));
  },
  async replace(data) {
    const s = get().session;
    if (!s) return;
    set({ data });
    await persist(() => replaceAll(s, data));
  },
}));
