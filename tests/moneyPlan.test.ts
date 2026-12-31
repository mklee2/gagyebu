import { describe, expect, it } from 'vitest';
import { emptyMoneyPlan, grandTotal, monthTotal, rowTotal } from '../src/lib/moneyPlan';

describe('머니플랜 계산', () => {
  it('월 합계, 행 합계, 특별비 총 합계를 계산한다', () => {
    const p = emptyMoneyPlan(2030);
    p.rows.event[0] = { text: '샘플 행사', amount: 100 };
    p.rows.tax[0] = { text: '샘플 세금', amount: 50 };
    p.rows.car[5] = { text: '샘플 보험', amount: 30 };
    expect(monthTotal(p, 0)).toBe(150);
    expect(monthTotal(p, 5)).toBe(30);
    expect(rowTotal(p, 'event')).toBe(100);
    expect(grandTotal(p)).toBe(180);
  });
});
