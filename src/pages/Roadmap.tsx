import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Download, Plus, Save, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/Layout';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useStore } from '@/store/store';
import { emptyShort, emptyYearly, pickBase, shortTotals, snapshotId, yearlySeries } from '@/lib/roadmap';
import { formatWon } from '@/lib/money';
import { nextPaint, renderToPngBlob, saveOrShare } from '@/lib/exportImage';
import { ShortRoadmapCard, YearlyRoadmapCard } from '@/components/share/RoadmapShareCard';
import type { Roadmap, ShortRoadmap, YearlyRoadmap } from '@/lib/types';
import { cn } from '@/lib/utils';

const MONTHS = Array.from({ length: 12 }, (_, i) => `${i + 1}월`);
const TABS = [
  { id: 'short', label: '단기 (1년)' },
  { id: 'mid', label: '중기 (10년)' },
  { id: 'long', label: '장기 (30년)' },
] as const;

/** 빈칸은 null, 숫자만 허용 (쉼표 가능). 잘못된 값은 'bad' */
function parseNum(s: string): number | null | 'bad' {
  const t = s.replace(/,/g, '').trim();
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : 'bad';
}
const show = (n: number | null | undefined) => (n == null ? '' : String(n));

export default function RoadmapPage() {
  const [tab, setTab] = useState<'short' | 'mid' | 'long'>('short');
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  return (
    <>
      <PageHeader title="로드맵" subtitle="매달 한 번 기록합니다. 연도와 월을 고르면 그 달의 기록이 열립니다" />
      <div className="mb-4 flex gap-2">
        {TABS.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={cn('rounded-full px-4 py-2 text-sm font-semibold transition', tab === t.id ? 'bg-primary text-primary-foreground shadow-md shadow-primary/30' : 'bg-card text-muted-foreground')}>
            {t.label}
          </button>
        ))}
      </div>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <YearSelect label="연도" value={year} onChange={setYear} />
        <MonthSelect label="작성 월" value={month} onChange={setMonth} />
      </div>
      {tab === 'short'
        ? <ShortPanel key={`short-${year}-${month}`} year={year} month={month} />
        : <YearlyPanel key={`${tab}-${year}-${month}`} kind={tab} year={year} month={month} />}
    </>
  );
}

function MonthSelect({ label, value, onChange }: { label: string; value: number; onChange(m: number): void }) {
  return (
    <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
      {label}
      <select aria-label={label} value={value} onChange={(e) => onChange(Number(e.target.value))}
        className="rounded-lg border border-input bg-background px-2 py-1 text-sm text-foreground outline-none focus:border-primary">
        {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => <option key={m} value={m}>{m}월</option>)}
      </select>
    </label>
  );
}

function useRoadmaps() {
  const roadmaps = useStore((s) => s.data.roadmaps);
  const upsert = useStore((s) => s.upsert);
  return { roadmaps, save: (r: Roadmap) => upsert('roadmap', [r]) };
}

/** 이 달의 시작 값. 기록이 없으면 이전 달 기록을 이어받는다 */
function seedFor<T extends ShortRoadmap | YearlyRoadmap>(roadmaps: Roadmap[], kind: 'short' | 'mid' | 'long', year: number, month: number, empty: () => T): { draft: T; copied: boolean } {
  const { base, copied } = pickBase(roadmaps, kind, year, month);
  if (!base) return { draft: empty(), copied: false };
  const id = snapshotId(kind, year, month);
  return { copied, draft: { ...(base as T), id, kind, month, year: 'year' in base ? year : undefined, startYear: 'startYear' in base ? year : undefined, feedback: copied ? '' : base.feedback } as T };
}

/** 숨은 카드를 PNG로 저장한다 (월말정산·주간정산과 같은 방식) */
export function useCardExport(filename: string) {
  const ref = useRef<HTMLDivElement>(null);
  const [exporting, setExporting] = useState(false);
  useEffect(() => {
    if (!exporting) return;
    (async () => {
      try {
        await nextPaint();
        const blob = await renderToPngBlob(ref.current!);
        const r = await saveOrShare(blob, filename);
        if (r === 'downloaded') toast.success('이미지를 저장했어요');
        if (r === 'shared') toast.success('공유 창을 열었어요');
      } catch (e) {
        console.error(e);
        toast.error('이미지를 만들지 못했어요');
      } finally {
        setExporting(false);
      }
    })();
  }, [exporting, filename]);
  return { ref, exporting, start: () => setExporting(true) };
}

export function ExportBar({ onExport, busy }: { onExport(): void; busy: boolean }) {
  return (
    <>
      <Button size="sm" variant="outline" onClick={onExport} disabled={busy}><Download /> 이미지 저장</Button>
    </>
  );
}

/* ---------- 단기 ---------- */

function ShortPanel({ year, month }: { year: number; month: number }) {
  const { roadmaps, save } = useRoadmaps();
  const [seed] = useState(() => seedFor<ShortRoadmap>(roadmaps, 'short', year, month, () => emptyShort(year, month)));
  const [draft, setDraft] = useState<ShortRoadmap>(seed.draft);
  const t = useMemo(() => shortTotals(draft), [draft]);
  const exp = useCardExport(`단기로드맵-${year}-${month}월.png`);

  const setRow = (key: 'expenses' | 'actual' | 'events', i: number, v: string) => {
    if (key === 'events') return setDraft((d) => ({ ...d, events: d.events.map((x, j) => (j === i ? v : x)) }));
    const p = parseNum(v);
    if (p === 'bad') return;
    setDraft((d) => ({ ...d, [key]: d[key].map((x, j) => (j === i ? p : x)) }));
  };
  const setIncome = (r: number, i: number, v: string) => {
    const p = parseNum(v);
    if (p === 'bad') return;
    setDraft((d) => ({ ...d, incomes: d.incomes.map((row, j) => (j === r ? { ...row, values: row.values.map((x, k) => (k === i ? p : x)) } : row)) }));
  };
  const setLabel = (r: number, v: string) => setDraft((d) => ({ ...d, incomes: d.incomes.map((row, j) => (j === r ? { ...row, label: v } : row)) }));
  const addIncome = () => setDraft((d) => ({ ...d, incomes: [...d.incomes, { label: '', values: Array(12).fill(null) }] }));
  const removeIncome = (r: number) => setDraft((d) => ({ ...d, incomes: d.incomes.filter((_, j) => j !== r) }));
  const onSave = () => { save(draft); toast.success(`${year}년 ${month}월 단기 로드맵을 저장했어요`); };

  return (
    <>
      <Card className="p-4">
        {seed.copied && (
          <p className="mb-3 rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
            {year}년 {month}월 기록이 아직 없어서 이전 기록의 내용을 가져왔어요. 고쳐서 저장하면 이 달 기록이 됩니다. 피드백은 새로 쓰세요.
          </p>
        )}
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-2">
            <Button size="sm" onClick={onSave}><Save /> 저장</Button>
            <ExportBar onExport={exp.start} busy={exp.exporting} />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[60rem] text-sm">
            <thead>
              <tr className="text-xs text-muted-foreground">
                <th className="sticky left-0 bg-card px-2 py-1 text-left">항목</th>
                {MONTHS.map((m) => <th key={m} className="px-1 py-1 text-right font-semibold">{m}</th>)}
                <th className="px-2 py-1 text-right font-semibold">합계</th>
              </tr>
            </thead>
            <tbody>
              {draft.incomes.map((row, r) => (
                <tr key={r} className="border-t border-border/50">
                  <td className="sticky left-0 bg-card px-1 py-1">
                    <div className="flex items-center gap-1">
                      <input aria-label={`수입 항목 ${r + 1}`} value={row.label} placeholder="수입 이름" onChange={(e) => setLabel(r, e.target.value)}
                        className="w-28 rounded-md border border-input bg-background px-2 py-1 outline-none focus:border-primary" />
                      <button aria-label="수입 항목 삭제" onClick={() => removeIncome(r)} className="p-1 text-muted-foreground hover:text-destructive"><Trash2 className="size-3.5" /></button>
                    </div>
                  </td>
                  {row.values.map((v, i) => (
                    <td key={i} className="px-1 py-1"><NumCell label={`${row.label || `수입 ${r + 1}`} ${i + 1}월`} value={v} onChange={(x) => setIncome(r, i, x)} /></td>
                  ))}
                  <td className="num px-2 py-1 text-right font-semibold">{formatWon(row.values.reduce<number>((s, x) => s + (x ?? 0), 0))}</td>
                </tr>
              ))}
              <tr><td colSpan={14} className="px-1 py-1"><button onClick={addIncome} className="inline-flex items-center gap-1 text-xs font-semibold text-primary"><Plus className="size-3.5" /> 수입 항목 추가</button></td></tr>
              <tr className="border-t-2 border-border font-bold">
                <td className="sticky left-0 bg-card px-2 py-2">수입 합계</td>
                {t.incomeByMonth.map((v, i) => <td key={i} className="num px-1 py-2 text-right">{v.toLocaleString('ko-KR')}</td>)}
                <td className="num px-2 py-2 text-right">{formatWon(t.incomeByMonth.reduce((s, v) => s + v, 0))}</td>
              </tr>
              <tr>
                <td className="sticky left-0 bg-card px-2 py-1 font-semibold">지출 합계</td>
                {draft.expenses.map((v, i) => <td key={i} className="px-1 py-1"><NumCell label={`지출 합계 ${i + 1}월`} value={v} onChange={(x) => setRow('expenses', i, x)} /></td>)}
                <td className="num px-2 py-1 text-right">{formatWon(draft.expenses.reduce<number>((s, v) => s + (v ?? 0), 0))}</td>
              </tr>
              <tr>
                <td className="sticky left-0 bg-card px-2 py-1 font-semibold">목표 저축</td>
                {t.targetByMonth.map((v, i) => <td key={i} className={cn('num px-1 py-1 text-right', v < 0 && 'text-expense')}>{v.toLocaleString('ko-KR')}</td>)}
                <td className="num px-2 py-1 text-right font-bold">{formatWon(t.annualTarget)}</td>
              </tr>
              <tr>
                <td className="sticky left-0 bg-card px-2 py-1 font-semibold">실 저축</td>
                {draft.actual.map((v, i) => <td key={i} className="px-1 py-1"><NumCell label={`실 저축 ${i + 1}월`} value={v} onChange={(x) => setRow('actual', i, x)} /></td>)}
                <td className="num px-2 py-1 text-right">{formatWon(t.annualActual)}</td>
              </tr>
              <tr>
                <td className="sticky left-0 bg-card px-2 py-1 font-semibold">오차</td>
                {t.diffByMonth.map((v, i) => <td key={i} className={cn('num px-1 py-1 text-right', v < 0 ? 'text-expense' : v > 0 ? 'text-positive' : '')}>{v.toLocaleString('ko-KR')}</td>)}
                <td />
              </tr>
              <tr>
                <td className="sticky left-0 bg-card px-2 py-1 font-semibold">달성률</td>
                {t.achievementByMonth.map((v, i) => <td key={i} className="num px-1 py-1 text-right text-xs">{Math.round(v * 1000) / 10}%</td>)}
                <td />
              </tr>
              <tr>
                <td className="sticky left-0 bg-card px-2 py-1 font-semibold">이벤트</td>
                {draft.events.map((v, i) => (
                  <td key={i} className="px-1 py-1"><input aria-label={`이벤트 ${i + 1}월`} value={v} onChange={(e) => setRow('events', i, e.target.value)}
                    className="w-full min-w-[5rem] rounded-md border border-input bg-background px-1 py-1 text-xs outline-none focus:border-primary" /></td>
                ))}
                <td />
              </tr>
            </tbody>
          </table>
        </div>
        <FeedbackBox label="단기 로드맵 피드백" value={draft.feedback} onChange={(v) => setDraft((d) => ({ ...d, feedback: v }))} />
      </Card>
      {exp.exporting && (
        <div aria-hidden style={{ position: 'fixed', left: -10000, top: 0, pointerEvents: 'none' }}>
          <div ref={exp.ref}><ShortRoadmapCard r={draft} /></div>
        </div>
      )}
    </>
  );
}

/* ---------- 중기·장기 (엑셀과 같이 연도가 열로 나열) ---------- */

function YearlyPanel({ kind, year, month }: { kind: 'mid' | 'long'; year: number; month: number }) {
  const years = kind === 'mid' ? 10 : 30;
  const title = kind === 'mid' ? '중기 로드맵 (10년)' : '장기 로드맵 (30년)';
  const { roadmaps, save } = useRoadmaps();
  const [seed] = useState(() => seedFor<YearlyRoadmap>(roadmaps, kind, year, month, () => emptyYearly(kind, years, year, month)));
  const [draft, setDraft] = useState<YearlyRoadmap>(seed.draft);
  const series = useMemo(() => yearlySeries(draft), [draft]);
  const exp = useCardExport(`${kind === 'mid' ? '중기' : '장기'}로드맵-${year}-${month}월.png`);

  const setTop = (k: 'startAsset', v: string) => {
    const p = parseNum(v);
    if (p === 'bad') return;
    setDraft((d) => ({ ...d, [k]: p ?? 0 }));
  };
  const setYear = (i: number, k: 'saving' | 'rate' | 'event' | 'age' | 'childAge', v: string) => {
    if (k === 'event') return setDraft((d) => ({ ...d, years: d.years.map((y, j) => (j === i ? { ...y, event: v } : y)) }));
    const p = parseNum(v);
    if (p === 'bad') return;
    // 나이는 비우면(null) 앞 연도 +1 자동 계산으로 돌아간다
    const val = k === 'rate' ? (p ?? 0) / 100 : k === 'age' || k === 'childAge' ? p : (p ?? 0);
    setDraft((d) => ({ ...d, years: d.years.map((y, j) => (j === i ? { ...y, [k]: val } : y)) }));
  };
  const onSave = () => { save(draft); toast.success(`${year}년 ${month}월 ${kind === 'mid' ? '중기' : '장기'} 로드맵을 저장했어요`); };

  const rowHead = 'sticky left-0 bg-card px-2 py-1 text-left text-xs font-semibold text-muted-foreground whitespace-nowrap';
  return (
    <>
      <Card className="p-4">
        {seed.copied && (
          <p className="mb-3 rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
            {year}년 {month}월 기록이 아직 없어서 이전 기록의 내용을 가져왔어요. 고쳐서 저장하면 이 달 기록이 됩니다. 피드백은 새로 쓰세요.
          </p>
        )}
        <div className="mb-3 flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
            현재 자산(원)
            <input aria-label="현재 자산(원)" inputMode="numeric" value={show(draft.startAsset)} onChange={(e) => setTop('startAsset', e.target.value)}
              className="w-36 rounded-lg border border-input bg-background px-2 py-1 text-sm text-foreground outline-none focus:border-primary" />
          </label>
          <div className="ml-auto flex gap-2">
            <Button size="sm" onClick={onSave}><Save /> 저장</Button>
            <ExportBar onExport={exp.start} busy={exp.exporting} />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="text-sm">
            <tbody>
              <tr className="border-b">
                <th className={rowHead}>년</th>
                {series.map((r) => <th key={r.year} className="px-2 py-1 text-right font-bold whitespace-nowrap">{r.year}년</th>)}
              </tr>
              <tr>
                <td className={rowHead}>나이</td>
                {draft.years.map((y, i) => <td key={i} className="px-1 py-1"><NumCell label={`${series[i].year}년 나이`} value={y.age ?? null} placeholder={String(series[i].age)} onChange={(v) => setYear(i, 'age', v)} /></td>)}
              </tr>
              <tr>
                <td className={rowHead}>아이 나이</td>
                {draft.years.map((y, i) => <td key={i} className="px-1 py-1"><NumCell label={`${series[i].year}년 아이 나이`} value={y.childAge ?? null} placeholder={String(series[i].childAge)} onChange={(v) => setYear(i, 'childAge', v)} /></td>)}
              </tr>
              <tr className="border-t border-border/50">
                <td className={rowHead}>1.현 자산</td>
                {series.map((r) => <td key={r.year} className="num px-2 py-1 text-right">{Math.round(r.asset).toLocaleString('ko-KR')}</td>)}
              </tr>
              <tr>
                <td className={rowHead}>2.연저축액</td>
                {draft.years.map((y, i) => <td key={i} className="px-1 py-1"><NumCell label={`${series[i].year}년 연저축`} value={y.saving} onChange={(v) => setYear(i, 'saving', v)} /></td>)}
              </tr>
              <tr>
                <td className={rowHead}>합계</td>
                {series.map((r) => <td key={r.year} className="num px-2 py-1 text-right">{Math.round(r.total).toLocaleString('ko-KR')}</td>)}
              </tr>
              <tr>
                <td className={rowHead}>3.수익률(%)</td>
                {draft.years.map((y, i) => <td key={i} className="px-1 py-1"><NumCell label={`${series[i].year}년 수익률`} value={Math.round(y.rate * 10000) / 100} onChange={(v) => setYear(i, 'rate', v)} /></td>)}
              </tr>
              <tr className="border-t border-border/50 font-bold">
                <td className={rowHead}>연합계</td>
                {series.map((r) => <td key={r.year} className="num px-2 py-1 text-right">{Math.round(r.end).toLocaleString('ko-KR')}</td>)}
              </tr>
              <tr>
                <td className={rowHead}>이벤트</td>
                {draft.years.map((y, i) => (
                  <td key={i} className="px-1 py-1"><input aria-label={`${series[i].year}년 이벤트`} value={y.event} onChange={(e) => setYear(i, 'event', e.target.value)}
                    className="w-28 rounded-md border border-input bg-background px-1 py-1 text-xs outline-none focus:border-primary" /></td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
        <FeedbackBox label={`${title} 피드백`} value={draft.feedback} onChange={(v) => setDraft((d) => ({ ...d, feedback: v }))} />
      </Card>
      {exp.exporting && (
        <div aria-hidden style={{ position: 'fixed', left: -10000, top: 0, pointerEvents: 'none' }}>
          <div ref={exp.ref}><YearlyRoadmapCard r={draft} title={title} /></div>
        </div>
      )}
    </>
  );
}

/** 연도 드롭다운. 기본 범위 2020~2060, 저장된 값이 범위 밖이면 그 값도 넣는다 */
export function YearSelect({ label, value, onChange }: { label: string; value: number; onChange(y: number): void }) {
  const opts = Array.from(new Set([...Array.from({ length: 41 }, (_, i) => 2020 + i), value])).sort((a, b) => a - b);
  return (
    <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
      {label}
      <select aria-label={label} value={value} onChange={(e) => onChange(Number(e.target.value))}
        className="rounded-lg border border-input bg-background px-2 py-1 text-sm text-foreground outline-none focus:border-primary">
        {opts.map((y) => <option key={y} value={y}>{y}년</option>)}
      </select>
    </label>
  );
}

export function FeedbackBox({ label, value, onChange }: { label: string; value: string; onChange(v: string): void }) {
  return (
    <div className="mt-4 space-y-1">
      <p className="text-sm font-bold">{label}</p>
      <textarea aria-label={label} rows={3} value={value} placeholder="이 로드맵에 대한 생각을 적어 보세요 (저장 버튼을 누르면 저장돼요)"
        onChange={(e) => onChange(e.target.value)}
        className="w-full resize-y rounded-xl border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary" />
    </div>
  );
}

/** 숫자 입력 칸. placeholder는 비워 둘 때 자동 계산되는 값을 보여 준다 */
export function NumCell({ label, value, onChange, placeholder = '-' }: { label: string; value: number | null; onChange(v: string): void; placeholder?: string }) {
  return (
    <input aria-label={label} inputMode="numeric" value={show(value)} placeholder={placeholder} onChange={(e) => onChange(e.target.value)}
      className="num w-full min-w-[5.5rem] rounded-md border border-input bg-background px-2 py-1 text-right outline-none focus:border-primary" />
  );
}
