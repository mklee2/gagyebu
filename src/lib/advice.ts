import type { MonthSummary } from '@/store/selectors';
import type { Category, Txn } from '@/lib/types';
import { formatWon, type Won } from '@/lib/money';

export interface Advice {
  empty: boolean;
  good: string[];
  improve: string[];
  next: string[];
}

type ByIdMap = Map<string, Category>;

export interface AdviceContext {
  /** 지난달보다 더 이전 달들 (최신순). 3개월 추세 계산에 쓴다. */
  before?: MonthSummary[];
  /** 이번 달 거래 (단건 지출 분석에 쓴다) */
  txns?: Txn[];
}

/** 지난달 대비 이 금액 이상 늘어난 항목만 개선점으로 본다 (잔돈 변동 무시) */
const MIN_INCREASE = 30_000;
/** 지난달 대비 이 비율(20%) 이상 늘어야 개선점으로 본다 */
const MIN_INCREASE_RATIO = 1.2;
const TOP_N = 3;
const BIG_TXN_RATIO = 0.1; // 한 건이 지출의 10% 이상이면 단건 지출로 안내
const TARGET_SAVING_RATE = 0.1; // 수입의 10%를 저축 목표로 제시
const FIXED_HEAVY_RATIO = 0.5; // 고정비가 지출의 절반을 넘으면 안내
const CONCENTRATION_RATIO = 0.7; // 상위 3개 항목이 지출의 70% 이상이면 안내

const isExpense = (id: string, byId: ByIdMap) => (byId.get(id)?.group ?? 'variable') !== 'income';
const nameOf = (id: string, byId: ByIdMap) => byId.get(id)?.name ?? '기타';
const pctOf = (part: number, whole: number) => Math.round((part / whole) * 100);

/** 이번 달 정산을 지난달·이전 달과 비교해 잘한 점, 개선할 점, 다음 달 할 일을 만든다. (순수 함수) */
export function buildAdvice(cur: MonthSummary, prev: MonthSummary, byId: ByIdMap, ctx: AdviceContext = {}): Advice {
  const good: string[] = [];
  const improve: string[] = [];
  const next: string[] = [];
  if (cur.income === 0 && cur.expense === 0) return { empty: true, good, improve, next };

  const expIds = [...new Set([...cur.byCategory.keys(), ...cur.budgetByCategory.keys()])].filter((id) => isExpense(id, byId));
  const rows = expIds.map((id) => ({
    id,
    budget: cur.budgetByCategory.get(id) ?? 0,
    actual: cur.byCategory.get(id) ?? 0,
    prev: prev.byCategory.get(id) ?? 0,
  }));
  const expBudget = cur.budget.fixed + cur.budget.variable;

  // ── 잘한 점 ──────────────────────────────────────────
  if (expBudget > 0 && cur.expense <= expBudget) {
    good.push(`지출 전체가 예산 안이에요 (예산 ${formatWon(expBudget)} · 지출 ${formatWon(cur.expense)})`);
  }
  rows
    .filter((r) => r.budget > 0 && r.actual < r.budget)
    .map((r) => ({ ...r, saving: r.budget - r.actual }))
    .sort((a, b) => b.saving - a.saving)
    .slice(0, TOP_N)
    .forEach((r) => good.push(`${nameOf(r.id, byId)}: 예산보다 ${formatWon(r.saving)} 적게 썼어요`));
  const tight = rows.filter((r) => r.budget > 0 && r.actual >= r.budget * 0.8 && r.actual <= r.budget);
  if (tight.length) good.push(`예산을 거의 딱 맞춘 항목: ${tight.slice(0, TOP_N).map((r) => nameOf(r.id, byId)).join(', ')}`);
  if (prev.expense > 0 && cur.expense < prev.expense) {
    good.push(`지난달보다 지출이 ${formatWon(prev.expense - cur.expense)} 줄었어요`);
  }
  if (cur.income > 0 && cur.balance > 0) {
    good.push(`수입에서 지출을 빼고 ${formatWon(cur.balance)}이 남았어요`);
  }
  if (cur.income > 0 && cur.balance > 0 && pctOf(cur.balance, cur.income) >= TARGET_SAVING_RATE * 100) {
    good.push(`저축률이 ${pctOf(cur.balance, cur.income)}%로 목표(${TARGET_SAVING_RATE * 100}%)를 넘었어요`);
  }
  const before = ctx.before ?? [];
  const trendMonths = [prev, ...before].filter((m) => m.expense > 0).slice(0, 3);
  if (trendMonths.length === 3 && cur.expense > 0) {
    const avg = trendMonths.reduce((s, m) => s + m.expense, 0) / 3;
    if (cur.expense < avg * 0.9) good.push(`최근 3개월 평균(${formatWon(Math.round(avg))})보다 ${formatWon(Math.round(avg - cur.expense))} 적게 썼어요`);
  }

  // ── 개선할 점 ────────────────────────────────────────
  rows
    .filter((r) => r.budget > 0 && r.actual > r.budget)
    .map((r) => ({ ...r, over: r.actual - r.budget }))
    .sort((a, b) => b.over - a.over)
    .slice(0, TOP_N)
    .forEach((r) => improve.push(`${nameOf(r.id, byId)}: 예산을 ${formatWon(r.over)} 넘겼어요`));
  rows
    .filter((r) => r.prev > 0 && r.actual - r.prev >= MIN_INCREASE && r.actual >= r.prev * MIN_INCREASE_RATIO)
    .map((r) => ({ ...r, up: r.actual - r.prev }))
    .sort((a, b) => b.up - a.up)
    .slice(0, TOP_N)
    .forEach((r) => {
      const pct = pctOf(r.up, r.prev);
      // 지난달 금액이 아주 작아 비율이 과장되면 퍼센트는 생략
      const tail = pct <= 300 ? ` (+${pct}%)` : '';
      improve.push(`${nameOf(r.id, byId)}: 지난달보다 ${formatWon(r.up)} 늘었어요${tail}`);
    });
  if (prev.expense > 0 && cur.expense > prev.expense) {
    improve.push(`지난달보다 전체 지출이 ${formatWon(cur.expense - prev.expense)} 늘었어요`);
  }
  if (trendMonths.length === 3 && cur.expense > 0) {
    const avg = trendMonths.reduce((s, m) => s + m.expense, 0) / 3;
    if (cur.expense > avg * 1.1) improve.push(`최근 3개월 평균(${formatWon(Math.round(avg))})보다 ${formatWon(Math.round(cur.expense - avg))} 많아요`);
  }
  const unbudgeted = rows.filter((r) => r.budget === 0 && r.actual > 0).sort((a, b) => b.actual - a.actual);
  unbudgeted.slice(0, TOP_N).forEach((r) => improve.push(`${nameOf(r.id, byId)}: 예산을 정하지 않았어요 (지출 ${formatWon(r.actual)})`));
  if (cur.income > 0 && cur.balance < 0) {
    improve.push(`지출이 수입보다 ${formatWon(-cur.balance)} 많아요`);
  }
  if (cur.income > 0 && cur.balance > 0 && pctOf(cur.balance, cur.income) < TARGET_SAVING_RATE * 100) {
    improve.push(`저축률이 ${pctOf(cur.balance, cur.income)}%예요. 수입의 ${TARGET_SAVING_RATE * 100}%(${formatWon(Math.round(cur.income * TARGET_SAVING_RATE))})를 남기는 것을 목표로 해 보세요`);
  }
  if (cur.expense > 0 && cur.fixed / cur.expense >= FIXED_HEAVY_RATIO) {
    improve.push(`고정 지출이 전체 지출의 ${pctOf(cur.fixed, cur.expense)}%를 차지해요`);
  }
  if (cur.expense > 0) {
    const top = [...cur.byCategory].filter(([id]) => isExpense(id, byId)).sort((a, b) => b[1] - a[1]);
    const topSum = top.slice(0, 3).reduce((s, [, v]) => s + v, 0);
    if (top.length > 3 && topSum / cur.expense >= CONCENTRATION_RATIO) {
      improve.push(`지출의 ${pctOf(topSum, cur.expense)}%가 상위 3개 항목(${top.slice(0, 3).map(([id]) => nameOf(id, byId)).join(', ')})에 몰려 있어요`);
    }
  }
  const bigTxns = (ctx.txns ?? [])
    .filter((t) => isExpense(t.categoryId, byId) && cur.expense > 0 && t.amount >= cur.expense * BIG_TXN_RATIO)
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 2);
  for (const t of bigTxns) {
    improve.push(`${t.date} ${nameOf(t.categoryId, byId)}${t.memo ? ` (${t.memo})` : ''} ${formatWon(t.amount)}: 전체 지출의 ${pctOf(t.amount, cur.expense)}%예요`);
  }

  // ── 다음 달에 해볼 것 ────────────────────────────────
  rows
    .filter((r) => r.budget > 0 && r.actual > r.budget)
    .map((r) => ({ ...r, over: r.actual - r.budget }))
    .sort((a, b) => b.over - a.over)
    .slice(0, 2)
    .forEach((r) => next.push(`${nameOf(r.id, byId)} 예산을 ${formatWon(Math.round((r.budget + r.actual) / 2))} 정도로 현실에 맞춰 보세요`));
  if (cur.income > 0 && pctOf(Math.max(cur.balance, 0), cur.income) < TARGET_SAVING_RATE * 100) {
    next.push(`저축 목표를 ${formatWon(Math.round(cur.income * TARGET_SAVING_RATE))}(수입의 ${TARGET_SAVING_RATE * 100}%)로 정해 보세요`);
  }
  if (cur.expense > 0 && cur.fixed / cur.expense >= FIXED_HEAVY_RATIO) {
    const biggestFixed = rows.filter((r) => byId.get(r.id)?.group === 'fixed').sort((a, b) => b.actual - a.actual)[0];
    if (biggestFixed && biggestFixed.actual > 0) next.push(`가장 큰 고정 지출인 ${nameOf(biggestFixed.id, byId)}부터 줄일 방법을 한 번 찾아 보세요`);
  }
  if (unbudgeted.length) next.push(`예산이 없는 ${unbudgeted.length}개 지출 항목에 다음 달 예산을 정해 보세요`);

  if (good.length === 0) good.push('잘한 점을 찾기엔 기록이 아직 적어요');
  if (improve.length === 0) improve.push('특별히 고칠 점은 보이지 않아요');
  if (next.length === 0) next.push('지금 흐름을 그대로 유지해 보세요');
  return { empty: false, good, improve, next: next.slice(0, 4) };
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
export function buildNextBudget(cur: MonthSummary, byId: ByIdMap, excluded: Set<string> = new Set()): BudgetLine[] {
  const ids = new Set([...cur.byCategory.keys(), ...cur.budgetByCategory.keys()]);
  const out: BudgetLine[] = [];
  for (const id of ids) {
    if (excluded.has(id)) continue; // 이번 달에서 숨긴 항목은 다음 달 예산에서도 뺀다
    // 수입도 포함한다 (예산 > 0이면 예산, 없으면 이번 달 실제 금액)
    const budget = cur.budgetByCategory.get(id) ?? 0;
    const actual = cur.byCategory.get(id) ?? 0;
    const amount = budget > 0 ? budget : actual;
    if (amount > 0) out.push({ categoryId: id, amount });
  }
  return out;
}

export interface YearMonthRow { label: string; income: number; expense: number }

/** 한 해 통계로 연간 조언을 만든다. (순수 함수) */
export function buildYearAdvice(months: YearMonthRow[], ranking: { name: string; value: number }[], totalInc: number, totalExp: number): Advice {
  const active = months.filter((m) => m.income > 0 || m.expense > 0);
  if (active.length === 0) return { empty: true, good: [], improve: [], next: [] };
  const good: string[] = [];
  const improve: string[] = [];
  const next: string[] = [];
  const saved = totalInc - totalExp;
  if (totalInc > 0) {
    const rate = Math.round((saved / totalInc) * 100);
    if (rate >= TARGET_SAVING_RATE * 100) good.push(`연간 저축률이 ${rate}%로 목표 ${TARGET_SAVING_RATE * 100}%를 넘었어요.`);
    else improve.push(`연간 저축률은 ${rate}%예요. 수입의 ${TARGET_SAVING_RATE * 100}%(${formatWon(Math.round(totalInc * TARGET_SAVING_RATE))})를 목표로 잡아 보세요.`);
  }
  if (saved > 0) good.push(`한 해 동안 ${formatWon(saved)}을 남겼어요.`);
  const deficit = active.filter((m) => m.expense > m.income);
  if (deficit.length > 0) improve.push(`${deficit.length}개월은 지출이 수입보다 많았어요 (${deficit.map((m) => m.label).join(', ')}).`);
  const peak = active.reduce((a, b) => (b.expense > a.expense ? b : a));
  if (peak.expense > 0) improve.push(`${peak.label}에 지출이 가장 많았어요 (${formatWon(peak.expense)}).`);
  const top = ranking[0];
  if (top && totalExp > 0 && top.value / totalExp >= 0.3) improve.push(`${top.name}이(가) 연간 지출의 ${pctOf(top.value, totalExp)}%를 차지해요. 이 항목부터 줄여 볼 수 있어요.`);
  next.push(`내년 저축 목표를 수입의 ${TARGET_SAVING_RATE * 100}%로 정하고, 매달 예산을 그 기준으로 세워 보세요.`);
  if (ranking.length > 0) next.push(`지출 상위 항목(${ranking.slice(0, 3).map((r) => r.name).join(', ')})의 예산을 먼저 점검해 보세요.`);
  return { empty: false, good: good.slice(0, 3), improve: improve.slice(0, 3), next: next.slice(0, 3) };
}

