import { describe, expect, it } from 'vitest';
import { buildAdvice, buildNextBudget } from '../src/lib/advice';
import { buildMonthIndex, emptySummary } from '../src/store/selectors';
import type { Category, Txn, Budget } from '../src/lib/types';
import type { YM } from '../src/lib/date';

const cat = (id: string, name: string, group: Category['group']): Category => ({ id, name, group, order: 0, color: '#000' });
const byId = new Map<string, Category>([
  ['inc', cat('inc', '월급', 'income')],
  ['food', cat('food', '식비', 'variable')],
  ['fun', cat('fun', '취미', 'variable')],
  ['rent', cat('rent', '월세', 'fixed')],
]);
const tx = (id: string, date: string, categoryId: string, amount: number): Txn => ({ id, date, categoryId, memo: '', amount, createdAt: 0 });
const bd = (month: YM, categoryId: string, amount: number): Budget => ({ id: `${month}:${categoryId}`, month, categoryId, amount });

describe('월말 AI 조언 (규칙 기반)', () => {
  it('지난달과 예산을 비교해 잘한 점·개선할 점을 만든다', () => {
    const txns = [
      tx('a', '2026-11-03', 'inc', 3_000_000),
      tx('b', '2026-11-05', 'food', 300_000),
      tx('c', '2026-11-06', 'fun', 100_000),
      tx('d', '2026-11-07', 'rent', 800_000),
      tx('e', '2026-12-02', 'inc', 3_000_000),
      tx('f', '2026-12-03', 'food', 420_000), // 지난달보다 +120,000 (+40%)
      tx('g', '2026-12-04', 'fun', 50_000),
      tx('h', '2026-12-05', 'rent', 800_000),
    ];
    const budgets = [bd('2026-12', 'food', 400_000), bd('2026-12', 'fun', 100_000), bd('2026-12', 'rent', 800_000)];
    const idx = buildMonthIndex(txns, budgets, byId);
    const cur = idx.get('2026-12')!;
    const prev = idx.get('2026-11')!;
    const advice = buildAdvice(cur, prev, byId);

    expect(advice.empty).toBe(false);
    expect(advice.good.join('\n')).toContain('지출 전체가 예산 안이에요');
    expect(advice.good.join('\n')).toContain('취미: 예산보다 50,000원 적게 썼어요');
    expect(advice.improve.join('\n')).toContain('식비: 예산을 20,000원 넘겼어요');
    expect(advice.improve.join('\n')).toContain('식비: 지난달보다 120,000원 늘었어요 (+40%)');
  });

  it('기록이 없으면 empty', () => {
    const empty = buildAdvice(emptySummary('2026-12'), emptySummary('2026-11'), byId);
    expect(empty.empty).toBe(true);
  });
});

describe('다음 달 예산 초안', () => {
  it('예산이 있으면 예산을, 없으면 실제 지출을 쓰고 수입은 뺀다', () => {
    const txns = [
      tx('a', '2026-12-01', 'inc', 3_000_000),
      tx('b', '2026-12-03', 'food', 420_000),
      tx('c', '2026-12-04', 'fun', 50_000),
    ];
    const budgets = [bd('2026-12', 'fun', 100_000), bd('2026-12', 'rent', 800_000)];
    const cur = buildMonthIndex(txns, budgets, byId).get('2026-12')!;
    const plan = Object.fromEntries(buildNextBudget(cur, byId).map((p) => [p.categoryId, p.amount]));
    expect(plan).toEqual({ inc: 3_000_000, food: 420_000, fun: 100_000, rent: 800_000 });
  });

  it('숨긴 항목은 다음 달 예산에서 뺀다', () => {
    const txns = [tx('a', '2026-12-03', 'food', 420_000), tx('b', '2026-12-04', 'fun', 50_000)];
    const cur = buildMonthIndex(txns, [], byId).get('2026-12')!;
    const plan = buildNextBudget(cur, byId, new Set(['fun'])).map((p) => p.categoryId);
    expect(plan).toEqual(['food']);
  });
});

describe('월말 AI 조언 확장', () => {
  it('저축률, 단건 지출, 다음 달 할 일을 포함한다', () => {
    const txns = [
      tx('a', '2026-12-01', 'inc', 2_000_000),
      tx('b', '2026-12-03', 'rent', 1_500_000), // 고정비 비중 큼
      tx('c', '2026-12-04', 'food', 200_000),
    ];
    const cur = buildMonthIndex(txns, [], byId).get('2026-12')!;
    const prev = buildMonthIndex([], [], byId).get('2026-11') ?? emptySummary('2026-11');
    const advice = buildAdvice(cur, prev, byId, { txns });
    expect(advice.good.join('\n')).toContain('저축률이 15%로 목표(10%)를 넘었어요');
    expect(advice.improve.join('\n')).toContain('2026-12-03 월세');
    expect(advice.next.length).toBeGreaterThan(0);
    expect(advice.next.join('\n')).toContain('가장 큰 고정 지출인 월세');
  });
});
