import type { MoneyPlan, MoneyRowKey } from './types';

export const MONEY_ROWS: { key: MoneyRowKey; label: string }[] = [
  { key: 'event', label: '이벤트(명절/생일)' },
  { key: 'tax', label: '세금' },
  { key: 'hospital', label: '병원' },
  { key: 'car', label: '자동차세(세금/보험)' },
];

const n = (x: number | null | undefined) => x ?? 0;

/** 한 달의 합계 (모든 행의 금액) */
export function monthTotal(p: MoneyPlan, month: number): number {
  return MONEY_ROWS.reduce((s, r) => s + n(p.rows[r.key][month].amount), 0);
}

/** 한 행의 합계 */
export function rowTotal(p: MoneyPlan, key: MoneyRowKey): number {
  return p.rows[key].reduce<number>((s, c) => s + n(c.amount), 0);
}

/** 특별비 총 합계 (12개월 전체) */
export function grandTotal(p: MoneyPlan): number {
  return Array.from({ length: 12 }, (_, i) => monthTotal(p, i)).reduce((s, v) => s + v, 0);
}

export function emptyMoneyPlan(year: number): MoneyPlan {
  const blank = () => Array.from({ length: 12 }, () => ({ text: '', amount: null }));
  return {
    id: `money-${year}`,
    year,
    rows: { event: blank(), tax: blank(), hospital: blank(), car: blank() },
    feedback: '',
  };
}
