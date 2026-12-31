import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Table2, BarChart3, Sparkles, Download } from 'lucide-react';
import { toast } from 'sonner';
import { useStore } from '@/store/store';
import { useCardExport } from '@/components/share/useCardExport';
import { YearStatsShareCard } from '@/components/share/YearStatsShareCard';
import { buildYearAdvice, type Advice } from '@/lib/advice';
import { PageHeader } from '@/components/Layout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { IncomeExpenseChart, RankBars } from '@/components/charts';
import { useCategories, useMonthIndex } from '@/store/selectors';
import { useUI } from '@/store/ui';
import { formatWon, sum } from '@/lib/money';
import { cn } from '@/lib/utils';

/** AI 조언 묶음을 저장용 글로 바꾼다 */
function adviceToText(a: Advice) {
  const block = (title: string, items: string[]) => (items.length ? `${title}\n${items.map((t) => `- ${t}`).join('\n')}` : '');
  return [block('잘한 점', a.good), block('개선할 점', a.improve), block('다음 해에 해볼 것', a.next)].filter(Boolean).join('\n\n');
}

export default function StatsPage() {
  const { month } = useUI();
  const [year, setYear] = useState(Number(month.slice(0, 4)));
  const [table, setTable] = useState(false);
  const idx = useMonthIndex();
  const { byId } = useCategories();

  const months = useMemo(() => Array.from({ length: 12 }, (_, i) => {
    const ym = `${year}-${String(i + 1).padStart(2, '0')}`;
    const s = idx.get(ym);
    return { ym, label: `${i + 1}월`, 수입: s?.income ?? 0, 지출: s?.expense ?? 0, 고정: s?.fixed ?? 0, 변동: s?.variable ?? 0 };
  }), [idx, year]);

  const ranking = useMemo(() => {
    const acc = new Map<string, number[]>();
    for (let i = 1; i <= 12; i++) {
      const s = idx.get(`${year}-${String(i).padStart(2, '0')}`);
      s?.byCategory.forEach((v, k) => { if (byId.get(k)?.group !== 'income') acc.set(k, [...(acc.get(k) ?? []), v]); });
    }
    return [...acc].map(([id, vs]) => ({ id, name: byId.get(id)?.name ?? id, value: sum(vs) })).sort((a, b) => b.value - a.value);
  }, [idx, year, byId]);

  const totalInc = sum(months.map((m) => m.수입));
  const totalExp = sum(months.map((m) => m.지출));
  const activeMonths = months.filter((m) => m.지출 > 0).length;

  const upsert = useStore((s) => s.upsert);
  const yearNotes = useStore((s) => s.data.yearNotes);
  const savedNote = (yearNotes ?? []).find((n) => n.id === `year:${year}`);
  const [feedback, setFeedback] = useState('');
  const [adviceText, setAdviceText] = useState('');
  useEffect(() => {
    setFeedback(savedNote?.feedback ?? '');
    setAdviceText(savedNote?.advice ?? '');
  }, [year, savedNote?.feedback, savedNote?.advice]);
  const yearRows = useMemo(() => months.map((m) => ({ label: m.label, income: m.수입, expense: m.지출 })), [months]);
  const imgExp = useCardExport(`${year}년통계.png`);

  const makeAdvice = () => {
    const a = buildYearAdvice(yearRows, ranking, totalInc, totalExp);
    if (a.empty) return toast.error('이 해에 기록이 없어서 조언을 만들 수 없어요');
    setAdviceText(adviceToText(a));
  };
  const saveNote = () => {
    upsert('yearNote', [{ id: `year:${year}`, kind: 'yearNote', year, feedback: feedback.trim(), advice: adviceText.trim() }]);
    toast.success(`${year}년 피드백을 저장했어요`);
  };

  return (
    <>
      <PageHeader title={`${year}년 통계`} subtitle="한 해의 흐름을 살펴봐요"
        right={<div className="flex items-center gap-1 rounded-xl border border-border/60 bg-card p-1 shadow-sm">
          <Button variant="ghost" size="iconSm" aria-label="이전 해" onClick={() => setYear(year - 1)}><ChevronLeft /></Button>
          <span className="px-2 text-sm font-bold num">{year}년</span>
          <Button variant="ghost" size="iconSm" aria-label="다음 해" onClick={() => setYear(year + 1)}><ChevronRight /></Button>
        </div>} />
      <div className="mb-4 grid grid-cols-2 gap-2 sm:gap-4 lg:grid-cols-4">
        {[
          ['연간 수입', totalInc, 'text-income'], ['연간 지출', totalExp, 'text-expense'],
          ['연간 저축(수입-지출)', totalInc - totalExp, ''], ['월평균 지출', activeMonths ? Math.round(totalExp / activeMonths) : 0, ''],
        ].map(([l, v, c]) => (
          <Card key={l as string} className="px-4 py-4 sm:px-5">
            <p className="text-xs font-semibold text-muted-foreground">{l}</p>
            <p className={cn('num mt-1 truncate text-lg font-extrabold sm:text-2xl', c as string)}>{formatWon(v as number)}</p>
          </Card>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>월별 수입·지출</CardTitle>
            <Button variant="ghost" size="sm" onClick={() => setTable(!table)}>{table ? <><BarChart3 /> 차트</> : <><Table2 /> 표</>}</Button>
          </CardHeader>
          <CardContent>
            {table ? (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="border-b text-xs text-muted-foreground"><th className="py-2 text-left">월</th><th className="text-right">수입</th><th className="text-right">고정</th><th className="text-right">변동</th><th className="text-right">지출</th><th className="text-right">잔액</th></tr></thead>
                  <tbody className="num">
                    {months.map((m) => (
                      <tr key={m.ym} className="border-b border-border/40">
                        <td className="py-2 font-semibold">{m.label}</td>
                        <td className="text-right">{m.수입.toLocaleString()}</td><td className="text-right">{m.고정.toLocaleString()}</td>
                        <td className="text-right">{m.변동.toLocaleString()}</td><td className="text-right font-semibold">{m.지출.toLocaleString()}</td>
                        <td className={cn('text-right font-semibold', m.수입 - m.지출 < 0 ? 'text-expense' : 'text-income')}>{(m.수입 - m.지출).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <IncomeExpenseChart data={months} height={300} />}
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>항목별 연간 지출</CardTitle></CardHeader>
          <CardContent>
            {ranking.length === 0 ? <p className="py-10 text-center text-sm text-muted-foreground">기록이 없어요</p> : <RankBars rows={ranking.slice(0, 12)} total={totalExp} />}
          </CardContent>
        </Card>
      </div>
      <Card className="mt-4">
        <CardHeader>
          <CardTitle>{year}년 피드백 · AI 조언</CardTitle>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={makeAdvice}><Sparkles /> AI 조언 받기</Button>
            <Button variant="outline" size="sm" onClick={saveNote}>저장</Button>
            <Button variant="outline" size="sm" onClick={imgExp.start} disabled={imgExp.exporting}><Download /> 이미지 저장</Button>
          </div>
        </CardHeader>
        <CardContent className="grid gap-3 lg:grid-cols-2">
          <label className="grid gap-1 text-sm">
            <span className="font-semibold">AI 조언 (고치거나 직접 써도 돼요)</span>
            <textarea rows={8} value={adviceText} onChange={(e) => setAdviceText(e.target.value)} placeholder="AI 조언 받기를 누르면 채워져요"
              className="w-full rounded-xl border border-border/60 bg-card p-3 text-sm outline-none focus:border-primary" />
          </label>
          <label className="grid gap-1 text-sm">
            <span className="font-semibold">내 피드백</span>
            <textarea rows={8} value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder="한 해를 돌아보며 느낀 점을 적어 보세요"
              className="w-full rounded-xl border border-border/60 bg-card p-3 text-sm outline-none focus:border-primary" />
          </label>
        </CardContent>
      </Card>
      {imgExp.dialog}
      {imgExp.exporting && (
        <div aria-hidden style={{ position: 'fixed', left: -10000, top: 0, pointerEvents: 'none' }}>
          <div ref={imgExp.ref} style={{ width: 720 }}>
            <YearStatsShareCard year={year} months={yearRows} totalInc={totalInc} totalExp={totalExp} ranking={ranking} feedback={feedback} advice={adviceText} table={table} />
          </div>
        </div>
      )}
    </>
  );
}
