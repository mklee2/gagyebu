import { useMemo } from 'react';
import { useStore } from './store';
import { sum } from '@/lib/money';
import { ymOf, type ISODate, type YM } from '@/lib/date';
import type { Category, CategoryGroup, Txn } from '@/lib/types';

export function useCategories() {
  const cats = useStore((s) => s.data.categories);
  return useMemo(() => {
    const sorted = cats.filter((c) => !c.archived).sort((a, b) => groupOrder(a.group) - groupOrder(b.group) || a.order - b.order);
    const byId = new Map(cats.map((c) => [c.id, c]));
    return { list: sorted, all: cats, byId, byGroup: (g: CategoryGroup) => sorted.filter((c) => c.group === g) };
  }, [cats]);
}
export function groupOrder(g: CategoryGroup) {
  return g === 'income' ? 0 : g === 'fixed' ? 1 : 2;
}

export interface MonthSummary {
  month: YM;
  income: number;
  fixed: number;
  variable: number;
  expense: number;
  balance: number;
  byCategory: Map<string, number>;
  budgetByCategory: Map<string, number>;
  budget: { income: number; fixed: number; variable: number };
}

/** 월별 집계를 한 번에 계산해 캐시 (거래 수천 건도 수 ms) */
export function useMonthIndex() {
  const txns = useStore((s) => s.data.txns);
  const budgets = useStore((s) => s.data.budgets);
  const { byId } = useCategories();
  return useMemo(() => buildMonthIndex(txns, budgets, byId), [txns, budgets, byId]);
}

export function buildMonthIndex(txns: Txn[], budgets: { month: YM; categoryId: string; amount: number }[], byId: Map<string, Category>) {
  const months = new Map<YM, { byCategory: Map<string, number[]>; budgetByCategory: Map<string, number[]> }>();
  const get = (m: YM) => {
    let x = months.get(m);
    if (!x) months.set(m, (x = { byCategory: new Map(), budgetByCategory: new Map() }));
    return x;
  };
  for (const t of txns) {
    const m = get(ymOf(t.date));
    const arr = m.byCategory.get(t.categoryId);
    if (arr) arr.push(t.amount);
    else m.byCategory.set(t.categoryId, [t.amount]);
  }
  for (const b of budgets) {
    const m = get(b.month);
    const arr = m.budgetByCategory.get(b.categoryId);
    if (arr) arr.push(b.amount);
    else m.budgetByCategory.set(b.categoryId, [b.amount]);
  }
  const out = new Map<YM, MonthSummary>();
  for (const [month, m] of months) {
    const byCategory = new Map([...m.byCategory].map(([k, v]) => [k, sum(v)]));
    const budgetByCategory = new Map([...m.budgetByCategory].map(([k, v]) => [k, sum(v)]));
    const g = (map: Map<string, number>, group: CategoryGroup) => sum([...map].filter(([k]) => (byId.get(k)?.group ?? 'variable') === group).map(([, v]) => v));
    const income = g(byCategory, 'income');
    const fixed = g(byCategory, 'fixed');
    const variable = g(byCategory, 'variable');
    out.set(month, {
      month, income, fixed, variable,
      expense: fixed + variable,
      balance: income - fixed - variable,
      byCategory, budgetByCategory,
      budget: { income: g(budgetByCategory, 'income'), fixed: g(budgetByCategory, 'fixed'), variable: g(budgetByCategory, 'variable') },
    });
  }
  return out;
}

export function emptySummary(month: YM): MonthSummary {
  return { month, income: 0, fixed: 0, variable: 0, expense: 0, balance: 0, byCategory: new Map(), budgetByCategory: new Map(), budget: { income: 0, fixed: 0, variable: 0 } };
}

export function useTxnsByDate() {
  const txns = useStore((s) => s.data.txns);
  return useMemo(() => {
    const m = new Map<ISODate, Txn[]>();
    for (const t of txns) {
      const a = m.get(t.date);
      if (a) a.push(t);
      else m.set(t.date, [t]);
    }
    return m;
  }, [txns]);
}
