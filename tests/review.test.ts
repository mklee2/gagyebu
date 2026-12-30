import { describe, expect, it } from 'vitest';
import { monthWeeks, weekAutoReview } from '../src/lib/review';
import type { Category, Plan, Txn } from '../src/lib/types';

const cats = new Map<string, Category>([
  ['food', { id: 'food', name: '식자재', group: 'variable', order: 0, color: '#000' }],
  ['dine', { id: 'dine', name: '외식', group: 'variable', order: 1, color: '#000' }],
  ['pay', { id: 'pay', name: '월급', group: 'income', order: 2, color: '#000' }],
]);
const tx = (id: string, date: string, categoryId: string, amount: number): Txn =>
  ({ id, date, categoryId, memo: '', amount, createdAt: 0 });
const plan = (id: string, date: string, amount: number): Plan => ({ id, date, memo: '', amount });

describe('monthWeeks', () => {
  it('목요일이 속한 달 기준으로 주차를 나눈다 (2026년 3월은 일요일 시작 주 4개)', () => {
    expect(monthWeeks('2026-03').map((w) => [w.week, w.start])).toEqual([
      [1, '2026-03-01'],
      [2, '2026-03-08'],
      [3, '2026-03-15'],
      [4, '2026-03-22'],
    ]);
  });
});

describe('weekAutoReview', () => {
  const today = '2026-12-31';

  it('무지출 데이, 주간 차액, 외식 건수를 주간정산 기준으로 계산한다', () => {
    const txns = [
      tx('a', '2026-03-02', 'food', 10000),
      tx('b', '2026-03-03', 'dine', 20000),
      tx('c', '2026-03-04', 'pay', 3000000), // 수입은 지출로 치지 않는다
    ];
    const plans = [plan('p', '2026-03-01', 50000)];
    const [w1, w2] = weekAutoReview('2026-03', txns, plans, cats, today);
    expect(w1).toEqual({ week: 1, noSpend: 5, diff: 20000, dining: 1 });
    expect(w2).toEqual({ week: 2, noSpend: 7, diff: 0, dining: 0 });
  });

  it('차액은 계획보다 많이 쓰면 마이너스', () => {
    const [w1] = weekAutoReview('2026-03', [tx('a', '2026-03-05', 'food', 70000)], [plan('p', '2026-03-05', 50000)], cats, today);
    expect(w1.diff).toBe(-20000);
  });

  it('달이 바뀌는 주는 그 달 날짜만 센다 (12월 5주차의 1월 1~2일 제외)', () => {
    const txns = [tx('a', '2027-01-01', 'dine', 30000), tx('b', '2026-12-30', 'food', 5000)];
    const plans = [plan('p', '2027-01-02', 99000), plan('q', '2026-12-28', 10000)];
    const weeks = weekAutoReview('2026-12', txns, plans, cats, today);
    const w5 = weeks.find((w) => w.week === 5)!;
    // 12/27~12/31만 센다: 계획 10000, 지출 5000, 외식 0, 무지출은 12/27~31 중 지출 없는 날 4일
    expect(w5).toEqual({ week: 5, noSpend: 4, diff: 5000, dining: 0 });
  });

  it('오늘 이후 날짜는 무지출 데이에서 뺀다', () => {
    const [w1] = weekAutoReview('2026-03', [], [], cats, '2026-03-03');
    // 1~3일만 셈: 지출이 없으니 3일
    expect(w1.noSpend).toBe(3);
  });
});
