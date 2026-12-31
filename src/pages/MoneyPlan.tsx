import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Save } from 'lucide-react';
import { PageHeader } from '@/components/Layout';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useStore } from '@/store/store';
import { emptyMoneyPlan, grandTotal, MONEY_ROWS, monthTotal, rowTotal } from '@/lib/moneyPlan';
import { formatWon } from '@/lib/money';
import type { MoneyPlan, MoneyRowKey } from '@/lib/types';
import { MoneyPlanShareCard } from '@/components/share/MoneyPlanShareCard';
import { ExportBar, FeedbackBox, YearSelect } from './Roadmap';
import { useCardExport } from '@/components/share/useCardExport';

const MONTHS = Array.from({ length: 12 }, (_, i) => `${i + 1}월`);

export default function MoneyPlanPage() {
  const saved = useStore((s) => s.data.moneyPlans);
  const upsert = useStore((s) => s.upsert);
  const [year, setYear] = useState(new Date().getFullYear());
  // 연도가 바뀌면 그 해의 저장본(없으면 빈 계획)으로 다시 시작한다
  const stored = saved.find((p) => p.year === year);
  return <PlanEditor key={year} year={year} initial={stored ?? emptyMoneyPlan(year)} onYear={setYear} onSave={(p) => { upsert('moneyPlan', [p]); toast.success(`${p.year}년 머니플랜을 저장했어요`); }} />;
}

function PlanEditor({ year, initial, onYear, onSave }: { year: number; initial: MoneyPlan; onYear(y: number): void; onSave(p: MoneyPlan): void }) {
  const [draft, setDraft] = useState<MoneyPlan>(initial);
  const exp = useCardExport(`머니플랜-${year}.png`);
  const total = useMemo(() => grandTotal(draft), [draft]);

  const setCell = (row: MoneyRowKey, m: number, patch: { text?: string; amount?: string }) => {
    setDraft((d) => {
      const cur = d.rows[row][m];
      let next = cur;
      if (patch.text !== undefined) next = { ...next, text: patch.text };
      if (patch.amount !== undefined) {
        const t = patch.amount.replace(/,/g, '').trim();
        const v = t === '' ? null : Number(t);
        if (v !== null && !Number.isFinite(v)) return d;
        next = { ...next, amount: v };
      }
      return { ...d, rows: { ...d.rows, [row]: d.rows[row].map((c, j) => (j === m ? next : c)) } };
    });
  };

  return (
    <>
      <PageHeader title="머니플랜" subtitle="이벤트·세금·병원·자동차세 같은 특별비를 월별로 계획합니다" />
      <Card className="p-4">
        <div className="mb-3 flex flex-wrap items-end gap-3">
          <YearSelect label="연도" value={year} onChange={onYear} />
          <div className="ml-auto flex gap-2">
            <Button size="sm" onClick={() => onSave(draft)}><Save /> 저장</Button>
            <ExportBar onExport={exp.start} busy={exp.exporting} />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="text-sm">
            <tbody>
              <tr className="border-b">
                <th className="sticky left-0 bg-card px-2 py-1 text-left text-xs text-muted-foreground">{year}년</th>
                {MONTHS.map((m) => <th key={m} colSpan={2} className="px-2 py-1 text-center font-bold">{m}</th>)}
              </tr>
              {MONEY_ROWS.map((r) => (
                <tr key={r.key} className="border-t border-border/50">
                  <td className="sticky left-0 bg-card px-2 py-1 align-top text-xs font-semibold text-muted-foreground whitespace-nowrap">{r.label}</td>
                  {draft.rows[r.key].map((c, m) => (
                    <td key={m} colSpan={2} className="px-1 py-1 align-top">
                      <div className="flex gap-1">
                        <input aria-label={`${r.label} ${m + 1}월 내용`} value={c.text} placeholder="내용" onChange={(e) => setCell(r.key, m, { text: e.target.value })}
                          className="w-24 rounded-md border border-input bg-background px-1 py-1 text-xs outline-none focus:border-primary" />
                        <input aria-label={`${r.label} ${m + 1}월 금액`} inputMode="numeric" value={c.amount ?? ''} placeholder="0" onChange={(e) => setCell(r.key, m, { amount: e.target.value })}
                          className="num w-24 rounded-md border border-input bg-background px-1 py-1 text-right text-xs outline-none focus:border-primary" />
                      </div>
                    </td>
                  ))}
                </tr>
              ))}
              <tr className="border-t-2 border-border font-bold">
                <td className="sticky left-0 bg-card px-2 py-2">총</td>
                {MONTHS.map((_, m) => <td key={m} colSpan={2} className="num px-2 py-2 text-right">{monthTotal(draft, m).toLocaleString('ko-KR')}</td>)}
              </tr>
            </tbody>
          </table>
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <div className="rounded-xl bg-muted/50 p-3 text-sm">
            <p className="mb-1 font-bold">행별 합계</p>
            {MONEY_ROWS.map((r) => (
              <div key={r.key} className="flex justify-between"><span>{r.label}</span><span className="num">{formatWon(rowTotal(draft, r.key))}</span></div>
            ))}
          </div>
          <div className="rounded-xl bg-primary/10 p-3">
            <p className="text-xs font-semibold text-muted-foreground">특별비 총 합계</p>
            <p className="num text-2xl font-extrabold">{formatWon(total)}</p>
          </div>
        </div>
        <FeedbackBox label={`${year}년 머니플랜 피드백`} value={draft.feedback} onChange={(v) => setDraft((d) => ({ ...d, feedback: v }))} />
      </Card>
      {exp.dialog}
      {exp.exporting && (
        <div aria-hidden style={{ position: 'fixed', left: -10000, top: 0, pointerEvents: 'none' }}>
          <div ref={exp.ref}><MoneyPlanShareCard p={draft} /></div>
        </div>
      )}
    </>
  );
}
