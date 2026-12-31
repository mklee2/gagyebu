import { describe, expect, it } from 'vitest';
import { shortTotals, yearlySeries } from '../src/lib/roadmap';
import type { ShortRoadmap, YearlyRoadmap } from '../src/lib/types';

describe('단기 로드맵', () => {
  it('수입 합계, 목표 저축, 오차, 달성률을 계산한다', () => {
    const r: ShortRoadmap = {
      id: 'short', year: 2026,
      incomes: [{ label: '월급', values: [1000, 1000, null, null, null, null, null, null, null, null, null, null] }, { label: '부수입', values: [500, null, null, null, null, null, null, null, null, null, null, null] }],
      expenses: [700, 800, null, null, null, null, null, null, null, null, null, null],
      actual: [600, 0, null, null, null, null, null, null, null, null, null, null],
      events: [],
      feedback: '',
    };
    const t = shortTotals(r);
    expect(t.incomeByMonth.slice(0, 2)).toEqual([1500, 1000]);
    expect(t.targetByMonth.slice(0, 2)).toEqual([800, 200]);
    expect(t.diffByMonth.slice(0, 2)).toEqual([200, 200]);
    expect(t.annualTarget).toBe(1000);
    expect(t.achievementByMonth[0]).toBeCloseTo(0.6);
  });
});

describe('중기·장기 로드맵', () => {
  it('현자산 + 연저축에 수익률을 곱해 다음 해 현자산으로 이어간다', () => {
    const r: YearlyRoadmap = {
      id: 'mid', startYear: 2026, startAge: 44, startChildAge: 11, startAsset: 1_000_000,
      years: [{ saving: 100_000, rate: 0.05, event: '' }, { saving: 50_000, rate: 0.05, event: '' }],
      feedback: '',
    };
    const s = yearlySeries(r);
    expect(s[0].end).toBeCloseTo(1_155_000);
    expect(s[1].asset).toBeCloseTo(1_155_000);
    expect(s[1].end).toBeCloseTo(1_265_250);
    expect(s[1].age).toBe(45);
    expect(s[1].childAge).toBe(12);
  });
});
