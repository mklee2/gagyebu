import type { ShortRoadmap, YearlyRoadmap } from './types';


const n = (x: number | null | undefined) => x ?? 0;
/** 수익률을 한 번도 입력하지 않았을 때 쓰는 값 */
export const DEFAULT_RATE = 0.05;

/**
 * 단기 로드맵 계산 (엑셀 「2026 단기 로드맵」과 같은 식)
 * - 수입 합계 = 수입 항목들의 합
 * - 목표 저축 = 수입 합계 - 지출 합계
 * - 오차 = 목표 저축 - 실제 저축
 * - 달성률 = 그 달의 실제 저축 / 연간 목표 저축
 */
export function shortTotals(r: ShortRoadmap) {
  const incomeByMonth = Array.from({ length: 12 }, (_, i) => r.incomes.reduce((s, row) => s + n(row.values[i]), 0));
  const targetByMonth = incomeByMonth.map((inc, i) => inc - n(r.expenses[i]));
  const diffByMonth = targetByMonth.map((t, i) => t - n(r.actual[i]));
  const annualTarget = targetByMonth.reduce((s, v) => s + v, 0);
  const annualActual = r.actual.reduce<number>((s, v) => s + n(v), 0);
  const achievementByMonth = r.actual.map((v) => (annualTarget ? n(v) / annualTarget : 0));
  return { incomeByMonth, targetByMonth, diffByMonth, annualTarget, annualActual, achievementByMonth };
}

/**
 * 중기·장기 로드맵 계산 (엑셀 「중기 로드맵」과 같은 식)
 * - 합계 = 현자산 + 연저축액
 * - 연합계 = 합계 × (1 + 수익률), 다음 해 현자산이 된다
 */
export function yearlySeries(r: YearlyRoadmap) {
  let asset = r.startAsset;
  // 나이: 입력값이 있으면 그 값을 기준으로 삼고, 비어 있으면 앞 연도 +1
  let age = r.startAge ?? 0;
  let childAge = r.startChildAge ?? 0;
  return r.years.map((y, i) => {
    age = y.age ?? (i === 0 ? age : age + 1);
    childAge = y.childAge ?? (i === 0 ? childAge : childAge + 1);
    // 연저축액 = 그해 수익금. 수익률은 수익금이 현 자산의 몇 %인지로 계산한다
    const profit = y.saving;
    const rate = asset > 0 ? profit / asset : 0;
    const total = asset + profit; // 합계 = 현 자산 + 수익금
    const end = total;           // 연합계 = 합계 (다음 해 현 자산)
    const row = {
      year: r.startYear + i,
      age,
      childAge,
      asset,
      saving: y.saving,
      total,
      rate,
      end,
      event: y.event,
    };
    asset = end;
    return row;
  });
}

/** 월별 기록의 id. 예: short-2026-03 */
export function snapshotId(kind: 'short' | 'mid' | 'long', year: number, month: number): string {
  return `${kind}-${year}-${String(month).padStart(2, '0')}`;
}

/**
 * 저장된 로드맵 중에서 편집을 시작할 값을 고른다.
 * 1) 같은 연도·월의 기록이 있으면 그것
 * 2) 없으면 그 이전에 가장 가까운 달의 기록 (내용을 이어받고 피드백은 비운다)
 * 3) 그래도 없으면 예전 저장분(월 없음)
 */
export function pickBase<T extends { id: string; kind?: string; year?: number; startYear?: number; month?: number }>(
  all: T[], kind: 'short' | 'mid' | 'long', year: number, month: number,
): { base: T | undefined; copied: boolean } {
  const mine = all.filter((r) => r.kind === kind || r.id === kind);
  const yearOf = (r: T) => r.year ?? r.startYear ?? 0;
  const exact = mine.find((r) => yearOf(r) === year && r.month === month);
  if (exact) return { base: exact, copied: false };
  const prior = mine
    .filter((r) => r.month !== undefined && (yearOf(r) < year || (yearOf(r) === year && (r.month ?? 0) < month)))
    .sort((a, b) => yearOf(b) * 100 + (b.month ?? 0) - (yearOf(a) * 100 + (a.month ?? 0)))[0];
  if (prior) return { base: prior, copied: true };
  return { base: mine.find((r) => r.month === undefined), copied: true };
}

export function emptyShort(year: number, month: number): ShortRoadmap {
  return {
    id: snapshotId('short', year, month),
    kind: 'short',
    month,
    year,
    incomes: [{ label: '월급', values: Array(12).fill(null) }],
    expenses: Array(12).fill(null),
    actual: Array(12).fill(null),
    events: Array(12).fill(''),
    feedback: '',
  };
}

export function emptyYearly(kind: 'mid' | 'long', years: number, startYear: number, month: number): YearlyRoadmap {
  return {
    id: snapshotId(kind, startYear, month),
    kind,
    month,
    startYear,
    startAge: 0,
    startChildAge: 0,
    startAsset: 0,
    years: Array.from({ length: years }, () => ({ saving: 0, rate: null, event: '', age: null, childAge: null })),
    feedback: '',
  };
}

/** 월별 통합 피드백의 id. 예: note-2026-03 */
export function noteId(year: number, month: number): string {
  return `note-${year}-${String(month).padStart(2, '0')}`;
}

/**
 * 이전 기록을 새 시작 연도에 맞춰 옮긴다 (중기·장기).
 * - 현 자산: 새 시작 연도 직전 해의 연합계로 이어간다 (이전 기록이 없으면 그대로)
 * - 나이·아이 나이: 시작 나이에 연도 차이만큼 더한다 (연도별 입력값은 그 해 나이라 그대로)
 * - 연도별 행: 연도 차이만큼 앞을 버리고 뒤를 빈 행으로 채워 길이를 유지한다
 */
export function shiftYearly(base: YearlyRoadmap, newStartYear: number): YearlyRoadmap {
  const diff = newStartYear - base.startYear;
  if (diff === 0) return { ...base, startYear: newStartYear };
  const n = base.years.length;
  const blank = () => ({ saving: 0, rate: null, event: '', age: null, childAge: null });
  if (diff < 0) {
    // 앞 연도로 가면 앞부분은 빈 행, 현 자산은 이전 기록의 시작 값을 그대로 둔다
    const pad = Array.from({ length: Math.min(-diff, n) }, blank);
    return { ...base, startYear: newStartYear, startAge: base.startAge != null ? base.startAge + diff : base.startAge, startChildAge: base.startChildAge != null ? base.startChildAge + diff : base.startChildAge, years: [...pad, ...base.years].slice(0, n) };
  }
  const series = yearlySeries(base);
  const before = Math.min(diff, series.length) - 1;
  const startAsset = before >= 0 ? series[before].end : base.startAsset;
  const kept = base.years.slice(diff);
  const years = [...kept, ...Array.from({ length: n - kept.length }, blank)];
  return {
    ...base,
    startYear: newStartYear,
    startAsset,
    startAge: base.startAge != null ? base.startAge + diff : base.startAge,
    startChildAge: base.startChildAge != null ? base.startChildAge + diff : base.startChildAge,
    years,
  };
}

