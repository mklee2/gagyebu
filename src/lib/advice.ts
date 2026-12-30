import type { MonthSummary } from '@/store/selectors';
import type { Category } from '@/lib/types';
import { formatWon, type Won } from '@/lib/money';

export interface Advice {
  empty: boolean;
  good: string[];
  improve: string[];
}

type ByIdMap = Map<string, Category>;

/** 지난달 대비 이 금액 이상 늘어난 항목만 개선점으로 본다 (잔돈 변동 무시) */
const MIN_INCREASE = 30_000;
/** 지난달 대비 이 비율(20%) 이상 늘어야 개선점으로 본다 */
const MIN_INCREASE_RATIO = 1.2;
const TOP_N = 3;

const isExpense = (id: string, byId: ByIdMap) => (byId.get(id)?.group ?? 'variable') !== 'income';
const nameOf = (id: string, byId: ByIdMap) => byId.get(id)?.name ?? '기타';

/** 이번 달 정산을 지난달과 비교해 잘한 점·개선할 점 문장을 만든다. (순수 함수) */
export function buildAdvice(cur: MonthSummary, prev: MonthSummary, byId: ByIdMap): Advice {
  const good: string[] = [];
  const improve: string[] = [];
  if (cur.income === 0 && cur.expense === 0) return { empty: true, good, improve };

  const expIds = [...new Set([...cur.byCategory.keys(), ...cur.budgetByCategory.keys()])].filter((id) => isExpense(id, byId));
  const rows = expIds.map((id) => ({
    id,
    budget: cur.budgetByCategory.get(id) ?? 0,
    actual: cur.byCategory.get(id) ?? 0,
    prev: prev.byCategory.get(id) ?? 0,
  }));

  // 잘한 점 ─ 전체 지출이 예산 안인지
  const expBudget = cur.budget.fixed + cur.budget.variable;
  if (expBudget > 0 && cur.expense <= expBudget) {
    good.push(`지출 전체가 예산 안이에요 (예산 ${formatWon(expBudget)} · 지출 ${formatWon(cur.expense)})`);
  }
  // 잘한 점 ─ 예산보다 적게 쓴 항목
  rows
    .filter((r) => r.budget > 0 && r.actual < r.budget)
    .map((r) => ({ ...r, saving: r.budget - r.actual }))
    .sort((a, b) => b.saving - a.saving)
    .slice(0, TOP_N)
    .forEach((r) => good.push(`${nameOf(r.id, byId)}: 예산보다 ${formatWon(r.saving)} 적게 썼어요`));
  // 잘한 점 ─ 지난달보다 지출이 준 경우
  if (prev.expense > 0 && cur.expense < prev.expense) {
    good.push(`지난달보다 지출이 ${formatWon(prev.expense - cur.expense)} 줄었어요`);
  }
  // 잘한 점 ─ 수입 안에서 남긴 금액
  if (cur.income > 0 && cur.balance > 0) {
    good.push(`수입에서 지출을 빼고 ${formatWon(cur.balance)}이 남았어요`);
  }

  // 개선할 점 ─ 예산 초과 항목
  rows
    .filter((r) => r.budget > 0 && r.actual > r.budget)
    .map((r) => ({ ...r, over: r.actual - r.budget }))
    .sort((a, b) => b.over - a.over)
    .slice(0, TOP_N)
    .forEach((r) => improve.push(`${nameOf(r.id, byId)}: 예산을 ${formatWon(r.over)} 넘겼어요`));
  // 개선할 점 ─ 지난달보다 크게 늘어난 항목
  rows
    .filter((r) => r.prev > 0 && r.actual - r.prev >= MIN_INCREASE && r.actual >= r.prev * MIN_INCREASE_RATIO)
    .map((r) => ({ ...r, up: r.actual - r.prev }))
    .sort((a, b) => b.up - a.up)
    .slice(0, TOP_N)
    .forEach((r) => {
      const pct = Math.round((r.up / r.prev) * 100);
      // 지난달 금액이 아주 작아 비율이 과장되면 퍼센트는 생략
      const tail = pct <= 300 ? ` (+${pct}%)` : '';
      improve.push(`${nameOf(r.id, byId)}: 지난달보다 ${formatWon(r.up)} 늘었어요${tail}`);
    });
  // 개선할 점 ─ 전체 지출이 지난달보다 늘어난 경우
  if (prev.expense > 0 && cur.expense > prev.expense) {
    improve.push(`지난달보다 전체 지출이 ${formatWon(cur.expense - prev.expense)} 늘었어요`);
  }
  // 개선할 점 ─ 예산 없이 쓴 지출 항목
  rows
    .filter((r) => r.budget === 0 && r.actual > 0)
    .sort((a, b) => b.actual - a.actual)
    .slice(0, TOP_N)
    .forEach((r) => improve.push(`${nameOf(r.id, byId)}: 예산을 정하지 않았어요 (지출 ${formatWon(r.actual)})`));
  // 개선할 점 ─ 지출이 수입보다 많은 경우
  if (cur.income > 0 && cur.balance < 0) {
    improve.push(`지출이 수입보다 ${formatWon(-cur.balance)} 많아요`);
  }

  if (good.length === 0) good.push('잘한 점을 찾기엔 기록이 아직 적어요');
  if (improve.length === 0) improve.push('특별히 고칠 점은 보이지 않아요');
  return { empty: false, good, improve };
}

export interface BudgetLine {
  categoryId: string;
  amount: Won;
}

/**
 * 다음 달 예산 초안 (단순 규칙, 임의 비율 없음)
 * - 이번 달 예산이 있는 지출 항목: 이번 달 예산을 그대로
 * - 예산이 없고 이번 달 지출이 있는 지출 항목: 이번 달 실제 지출
 * - 수입 항목은 제외
 */
export function buildNextBudget(cur: MonthSummary, byId: ByIdMap): BudgetLine[] {
  const ids = new Set([...cur.byCategory.keys(), ...cur.budgetByCategory.keys()]);
  const out: BudgetLine[] = [];
  for (const id of ids) {
    if (!isExpense(id, byId)) continue;
    const budget = cur.budgetByCategory.get(id) ?? 0;
    const actual = cur.byCategory.get(id) ?? 0;
    const amount = budget > 0 ? budget : actual;
    if (amount > 0) out.push({ categoryId: id, amount });
  }
  return out;
}
