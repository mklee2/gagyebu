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
 * 월말정산은 그 달 안에서만 센다. 걸친 주의 다른 달 날짜(예: 12월 5주차의 1월 1~2일)는 제외한다.
 * - noSpend: 그 달 날짜 중 지출이 0건인 날 수 (오늘 이후 날짜는 제외)
 * - diff: 그 달 날짜의 계획 합계 - 지출 합계 (주간정산 화면과 같은 식)
 * - dining: 그 달 날짜의 카테고리 '외식' 지출 건수
 */
export function weekAutoReview(ym: YM, txns: Txn[], plans: Plan[], byId: Map<string, Category>, today: ISODate): WeekReview[] {
  const expenses = txns.filter((t) => {
    const g = byId.get(t.categoryId)?.group;
    return g !== undefined && g !== 'income';
  });
  return monthWeeks(ym).map(({ week, start }) => {
    const days = weekDays(start).filter((d) => d.startsWith(ym + '-'));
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
