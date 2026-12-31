import { describe, expect, it } from 'vitest';
import { noteId, pickBase, shortTotals, snapshotId, yearlySeries } from '../src/lib/roadmap';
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
  it('현자산에 수익률만 곱해 다음 해 현자산으로 이어간다', () => {
    const r: YearlyRoadmap = {
      id: 'mid', startYear: 2026, startAge: 44, startChildAge: 11, startAsset: 1_000_000,
      years: [{ saving: 100_000, rate: 0.05, event: '' }, { saving: 50_000, rate: 0.05, event: '' }],
      feedback: '',
    };
    const s = yearlySeries(r);
    // 연저축액은 계산에 넣지 않는다: 1,000,000 × 1.05 = 1,050,000
    expect(s[0].end).toBeCloseTo(1_050_000);
    expect(s[1].asset).toBeCloseTo(1_050_000);
    expect(s[1].end).toBeCloseTo(1_102_500);
    expect(s[1].age).toBe(45);
    expect(s[1].childAge).toBe(12);
  });
});

describe('나이 자동 계산', () => {
  it('비워 둔 나이는 앞 연도 +1, 입력한 값은 이후 연도의 기준이 된다', () => {
    const r: YearlyRoadmap = {
      id: 'long', startYear: 2030, startAsset: 0, feedback: '',
      years: [
        { saving: 0, rate: 0, event: '', age: 40, childAge: 5 },
        { saving: 0, rate: 0, event: '', age: null, childAge: null },
        { saving: 0, rate: 0, event: '', age: 50, childAge: null },
        { saving: 0, rate: 0, event: '', age: null, childAge: null },
      ],
    };
    const s = yearlySeries(r);
    expect(s.map((x) => x.age)).toEqual([40, 41, 50, 51]);
    expect(s.map((x) => x.childAge)).toEqual([5, 6, 7, 8]);
  });
});

describe('월별 기록', () => {
  const mk = (year: number, month: number, text: string) => ({
    id: snapshotId('short', year, month), kind: 'short' as const, year, month, events: [text], feedback: `${month}월 피드백`,
    incomes: [], expenses: [], actual: [],
  });
  it('같은 달 기록이 있으면 그대로 쓴다', () => {
    const all = [mk(2026, 3, 'a'), mk(2026, 4, 'b')];
    const r = pickBase(all, 'short', 2026, 4);
    expect(r.copied).toBe(false);
    expect(r.base?.events).toEqual(['b']);
  });
  it('기록이 없으면 이전 달 기록을 이어받는다', () => {
    const all = [mk(2026, 3, 'a'), mk(2026, 1, 'x')];
    const r = pickBase(all, 'short', 2026, 5);
    expect(r.copied).toBe(true);
    expect(r.base?.events).toEqual(['a']);
  });
  it('예전 저장분(월 없음)은 기록이 전혀 없을 때만 쓴다', () => {
    const legacy = { id: 'short', year: 2026, events: ['old'], feedback: '', incomes: [], expenses: [], actual: [] };
    expect(pickBase([legacy], 'short', 2026, 7).base?.events).toEqual(['old']);
    expect(pickBase([legacy, mk(2026, 2, 'new')], 'short', 2026, 7).base?.events).toEqual(['new']);
  });
});

describe('월별 통합 피드백', () => {
  it('연도와 월로 id를 만든다', () => {
    expect(noteId(2026, 3)).toBe('note-2026-03');
    expect(noteId(2026, 12)).not.toBe(noteId(2026, 1));
  });
});

describe('수익률 이어받기', () => {
  it('비운 수익률은 앞 연도 값을 쓰고, 첫 해가 비면 5%를 쓴다', () => {
    const r: YearlyRoadmap = {
      id: 'mid', startYear: 2026, startAsset: 1000, feedback: '',
      years: [
        { saving: 0, rate: null, event: '' },
        { saving: 0, rate: 0.07, event: '' },
        { saving: 0, rate: null, event: '' },
        { saving: 0, rate: 0.03, event: '' },
        { saving: 0, rate: null, event: '' },
      ],
    };
    const s = yearlySeries(r);
    expect(s.map((x) => x.rate)).toEqual([0.05, 0.07, 0.07, 0.03, 0.03]);
    // 첫 해: 1000 * 1.05 = 1050, 둘째 해: 1050 * 1.07 = 1123.5
    expect(s[0].end).toBeCloseTo(1050);
    expect(s[1].end).toBeCloseTo(1123.5);
  });
});

