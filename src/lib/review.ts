import { addDays, fromISO, toISO, weekDays, weekStart, type ISODate, type YM } from './date';
import { sumBy } from './money';
import type { Category, Plan, Txn, WeekReview } from './types';

/**
 * 월의 주차 목록. 주차 기준은 weekLabel과 같다: 일~토 주이고, 목요일이 속한 달의 ceil(일/7)번째 주.
 * 반환된 start는 그 주의 일요일.
 */
export function monthWeeks(ym: YM): { week: number; start: ISODate }[] {
  const [y, m] = ym.split('-').map(Number);
  const last = new Date(y, m, 0).getDate();
  const found = new Map<number, ISODate>();
  for (let d = 1; d <= last; d++) {
    const start = weekStart(toISO(new Date(y, m - 1, d)));
    const thu = fromISO(addDays(start, 4));
    if (thu.getFullYear() !== y || thu.getMonth() !== m - 1) continue;
    found.set(Math.ceil(thu.getDate() / 7), start);
  }
  return [...found].sort(([a], [b]) => a - b).map(([week, start]) => ({ week, start }));
}

/**
 * 주간정산 기준으로 월말 회고의 주차 값을 계산한다.
 * - noSpend: 그 주의 날짜 중 지출이 0건인 날 수 (오늘 이후 날짜는 제외)
 * - diff: 주간 계획 합계 - 주간 지출 합계 (주간정산 화면과 같은 식)
 * - dining: 카테고리가 '외식'인 지출 건수
 */
export function weekAutoReview(ym: YM, txns: Txn[], plans: Plan[], byId: Map<string, Category>, today: ISODate): WeekReview[] {
  const expenses = txns.filter((t) => {
    const g = byId.get(t.categoryId)?.group;
    return g !== undefined && g !== 'income';
  });
  return monthWeeks(ym).map(({ week, start }) => {
    const days = weekDays(start);
    const daySet = new Set(days);
    const weekExp = expenses.filter((t) => daySet.has(t.date));
    const weekPlans = plans.filter((p) => daySet.has(p.date));
    const spentDays = new Set(weekExp.map((t) => t.date));
    const noSpend = days.filter((d) => d <= today && !spentDays.has(d)).length;
    const diff = sumBy(weekPlans, (p) => p.amount) - sumBy(weekExp, (t) => t.amount);
    const dining = weekExp.filter((t) => byId.get(t.categoryId)?.name === '외식').length;
    return { week, noSpend, diff, dining };
  });
}
