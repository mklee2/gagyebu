import { describe, expect, it } from 'vitest';
import { noteId, pickBase, shiftYearly, shortTotals, snapshotId, yearlySeries } from '../src/lib/roadmap';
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
  it('연저축액은 수익금이고, 수익률은 수익금 ÷ 현 자산, 연합계는 현 자산 + 수익금', () => {
    const r: YearlyRoadmap = {
      id: 'mid', startYear: 2026, startAsset: 1_000_000, feedback: '',
      years: [{ saving: 600_000, rate: null, event: '' }, { saving: 100_000, rate: null, event: '' }],
    };
    const s = yearlySeries(r);
    expect(s[0].rate).toBeCloseTo(0.6);
    expect(s[0].end).toBeCloseTo(1_600_000);
    expect(s[1].asset).toBeCloseTo(1_600_000);
    expect(s[1].rate).toBeCloseTo(100_000 / 1_600_000);
    expect(s[1].end).toBeCloseTo(1_700_000);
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

describe('로드맵 연도 옮기기 (shiftYearly)', () => {
  const base: YearlyRoadmap = {
    id: 'long-2026-12', kind: 'long', startYear: 2026, month: 12, startAge: 40, startChildAge: 5, startAsset: 1_000_000,
    years: [
      { saving: 600_000, rate: null, event: 'A', age: null, childAge: null },
      { saving: 100_000, rate: null, event: 'B', age: null, childAge: null },
      { saving: 0, rate: null, event: '', age: null, childAge: null },
    ],
    feedback: '',
  };
  it('같은 연도면 그대로', () => {
    const r = shiftYearly(base, 2026);
    expect(r.startAsset).toBe(1_000_000);
    expect(r.years[0].event).toBe('A');
  });
  it('다음 해로 옮기면 자산은 앞 해 연합계, 행과 나이는 한 칸씩 밀린다', () => {
    const r = shiftYearly(base, 2027);
    expect(r.startYear).toBe(2027);
    expect(r.startAsset).toBe(1_600_000);
    expect(r.startAge).toBe(41);
    expect(r.startChildAge).toBe(6);
    expect(r.years).toHaveLength(3);
    expect(r.years[0].event).toBe('B');
    expect(r.years[0].saving).toBe(100_000);
    expect(r.years[2].saving).toBe(0);
  });
});

