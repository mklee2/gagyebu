import type { ShortRoadmap, YearlyRoadmap } from './types';

const n = (x: number | null | undefined) => x ?? 0;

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
    const total = asset + y.saving;
    const end = total * (1 + y.rate);
    const row = {
      year: r.startYear + i,
      age,
      childAge,
      asset,
      saving: y.saving,
      total,
      rate: y.rate,
      end,
      event: y.event,
    };
    asset = end;
    return row;
  });
}

export function emptyShort(year: number): ShortRoadmap {
  return {
    id: 'short',
    year,
    incomes: [{ label: '월급', values: Array(12).fill(null) }],
    expenses: Array(12).fill(null),
    actual: Array(12).fill(null),
    events: Array(12).fill(''),
    feedback: '',
  };
}

export function emptyYearly(id: 'mid' | 'long', years: number, startYear: number): YearlyRoadmap {
  return {
    id,
    startYear,
    startAge: 0,
    startChildAge: 0,
    startAsset: 0,
    years: Array.from({ length: years }, () => ({ saving: 0, rate: 0.05, event: '', age: null, childAge: null })),
    feedback: '',
  };
}
