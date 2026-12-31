import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarPlus, Copy, Download, PieChart as PieIcon, Sparkles, Trash2 } from 'lucide-react';
import { CategoryDonut } from '@/components/CategoryDonut';
import { MonthReviewEditor } from '@/components/MonthReviewEditor';
import { buildAdvice, buildNextBudget } from '@/lib/advice';
import { toast } from 'sonner';
import { MonthShareCard } from '@/components/share/MonthShareCard';
import { askMaskAmounts, nextPaint, renderToPngBlob, saveOrShare } from '@/lib/exportImage';
import { PageHeader } from '@/components/Layout';
import { MonthPicker } from '@/components/MonthPicker';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/dialog';
import { TxnRow } from '@/components/TxnRow';
import { TxnEditor } from '@/components/TxnEditor';
import { useStore } from '@/store/store';
import { useUI } from '@/store/ui';
import { emptySummary, useCategories, useMonthIndex } from '@/store/selectors';
import { addMonths, monthLabel, today, ymOf, type YM } from '@/lib/date';
import { weekAutoReview } from '@/lib/review';
import { formatWon, safeParseWon, sum } from '@/lib/money';
import type { Category, CategoryGroup, MonthReview, Txn } from '@/lib/types';
import { cn } from '@/lib/utils';
import { GROUP_LABEL } from '@/lib/defaults';

export default function MonthlyPage() {
  const { month, setMonth } = useUI();
  const idx = useMonthIndex();
  const { list, byId } = useCategories();
  const budgets = useStore((s) => s.data.budgets);
  const upsert = useStore((s) => s.upsert);
  const remove = useStore((s) => s.remove);
  const txns = useStore((s) => s.data.txns);
  const [detail, setDetail] = useState<Category | null>(null);
  const [edit, setEdit] = useState<Txn | null>(null);
  const m = idx.get(month) ?? emptySummary(month);
  // 이번 달에서 숨긴 항목 (예산 레코드의 hidden 표시)
  const hiddenIds = useMemo(() => new Set(budgets.filter((b) => b.month === month && b.hidden).map((b) => b.categoryId)), [budgets, month]);
  const hideCategory = (c: Category) => upsert('budget', [{ id: `${month}:${c.id}`, month, categoryId: c.id, amount: 0, hidden: true }]);
  const restoreCategory = (c: Category) => remove('budget', [`${month}:${c.id}`]);

  const setBudget = (c: Category, amount: number | null) => {
    const id = `${month}:${c.id}`;
    if (amount == null || amount === 0) remove('budget', [id]);
    else upsert('budget', [{ id, month, categoryId: c.id, amount }]);
  };
  const copyPrev = () => {
    const prev = addMonths(month, -1);
    const src = budgets.filter((b) => b.month === prev);
    if (!src.length) return toast.error(`${monthLabel(prev)} 예산이 없어요.`);
    if (budgets.some((b) => b.month === month) && !confirm('이번 달 예산을 지난달 예산으로 덮어쓸까요?')) return;
    remove('budget', budgets.filter((b) => b.month === month).map((b) => b.id));
    upsert('budget', src.map((b) => ({ ...b, id: `${month}:${b.categoryId}`, month })));
    toast.success('지난달 예산을 복사했어요');
  };
  const makeNextBudget = () => {
    const next = addMonths(month, 1);
    const plan = buildNextBudget(m, byId, hiddenIds);
    if (!plan.length) return toast.error('이번 달 지출이나 예산이 없어서 다음 달 예산을 만들 수 없어요.');
    if (budgets.some((b) => b.month === next) && !confirm(`${monthLabel(next)} 예산을 이번 달 기준으로 덮어쓸까요?`)) return;
    remove('budget', budgets.filter((b) => b.month === next).map((b) => b.id));
    upsert('budget', plan.map((p) => ({ id: `${next}:${p.categoryId}`, month: next, categoryId: p.categoryId, amount: p.amount })));
    toast.success(`${monthLabel(next)} 예산을 만들었어요`, { action: { label: '보기', onClick: () => setMonth(next) } });
  };
  const notes = useStore((s) => s.data.notes);
  const reviews = useStore((s) => s.data.reviews);
  const plans = useStore((s) => s.data.plans);
  const weeklyAuto = useMemo(() => weekAutoReview(month, txns, plans, byId, today()), [month, txns, plans, byId]);
  const review = reviews.find((r) => r.id === month);
  const saveReview = (r: MonthReview | null) => {
    if (r == null) remove('review', [month]);
    else upsert('review', [r]);
  };
  const noteId = (g: CategoryGroup, kind: 'budget' | 'settle') => (kind === 'budget' ? `${month}:${g}:budget` : `${month}:${g}`);
  const noteOf = (g: CategoryGroup, kind: 'budget' | 'settle' = 'settle') => notes.find((n) => n.id === noteId(g, kind))?.text ?? '';
  const saveNote = (g: CategoryGroup, text: string, kind: 'budget' | 'settle' = 'settle') => {
    const id = noteId(g, kind);
    if (text.trim() === '') remove('note', [id]);
    else upsert('note', [{ id, month, group: g, kind, text: text.trim() }]);
  };
  const advice = useMemo(() => {
    const prev = idx.get(addMonths(month, -1)) ?? emptySummary(addMonths(month, -1));
    const before = [addMonths(month, -2), addMonths(month, -3)].map((ym) => idx.get(ym) ?? emptySummary(ym));
    const monthTxns = txns.filter((t) => ymOf(t.date) === month);
    return buildAdvice(m, prev, byId, { before, txns: monthTxns });
  }, [m, idx, byId, month, txns]);
  const [adviceOpen, setAdviceOpen] = useState(false);

  const section = (g: CategoryGroup) => {
    const cats = list.filter((c) => c.group === g || (c.group === g && c.archived));
    const extra = [...m.byCategory.keys(), ...m.budgetByCategory.keys()].map((id) => byId.get(id)).filter((c): c is Category => !!c && c.group === g && !cats.includes(c));
    const all = [...cats, ...extra].map((c) => ({ c, budget: m.budgetByCategory.get(c.id) ?? 0, actual: m.byCategory.get(c.id) ?? 0 }));
    const rows = all.filter((r) => !hiddenIds.has(r.c.id));
    const hidden = all.filter((r) => hiddenIds.has(r.c.id)).map((r) => r.c);
    const b = sum(rows.map((r) => r.budget));
    const a = sum(rows.map((r) => r.actual));
    return { rows, hidden, b, a, all };
  };
  const inc = section('income');
  const fix = section('fixed');
  const vari = section('variable');
  const expB = fix.b + vari.b, expA = fix.a + vari.a;

  const [chart, setChart] = useState(false);
  const donutRows = [...fix.all, ...vari.all]
    .filter((r) => r.actual > 0)
    .map((r) => ({ id: r.c.id, name: r.c.name, color: r.c.color, value: r.actual }))
    .sort((a, b) => b.value - a.value);

  const [exporting, setExporting] = useState(false);
  const [mask, setMask] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!exporting) return;
    (async () => {
      try {
        await nextPaint();
        const blob = await renderToPngBlob(cardRef.current!, { mask });
        const r = await saveOrShare(blob, `월말정산-${month}.png`);
        if (r === 'downloaded') toast.success('이미지를 저장했어요');
        if (r === 'shared') toast.success('공유 창을 열었어요');
      } catch (e) {
        console.error(e);
        toast.error('이미지를 만들지 못했어요');
      } finally {
        setExporting(false);
      }
    })();
  }, [exporting, month, mask]);

  const detailTx = useMemo(() => detail ? txns.filter((t) => t.categoryId === detail.id && ymOf(t.date) === month).sort((a, b) => a.date.localeCompare(b.date)) : [], [detail, txns, month]);

  return (
    <>
      <PageHeader title="월말 정산" subtitle="예산과 실제를 비교해요 · 예산 칸을 눌러 바로 수정"
        right={
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <Button variant="outline" size="sm" aria-label="이미지 저장" onClick={() => { setMask(askMaskAmounts()); setExporting(true); }} disabled={exporting}>
              <Download /><span className="hidden sm:inline">이미지 저장</span>
            </Button>
            <Button variant="outline" size="sm" aria-label="그래프 보기" onClick={() => setChart(true)}>
              <PieIcon /><span className="hidden sm:inline">그래프 보기</span>
            </Button>
            <Button variant="outline" size="sm" aria-label="월말 AI 조언 보기" onClick={() => setAdviceOpen(true)}>
              <Sparkles /><span className="hidden sm:inline">AI 조언</span>
            </Button>
            <Button variant="outline" size="sm" aria-label="지난달 예산 복사" onClick={copyPrev}>
              <Copy /><span className="hidden sm:inline">지난달 예산 복사</span>
            </Button>
            <Button variant="outline" size="sm" aria-label="다음 달 예산 만들기" onClick={makeNextBudget}>
              <CalendarPlus /><span className="hidden sm:inline">다음 달 예산 만들기</span>
            </Button>
            <div className="ml-auto sm:ml-0"><MonthPicker value={month} onChange={setMonth} /></div>
          </div>
        } />

      <div className="mb-4 grid grid-cols-2 gap-2 sm:gap-4 lg:grid-cols-4">
        <Summary label="수입" value={inc.a} sub={`예산 ${formatWon(inc.b)}`} tone="income" />
        <Summary label="지출" value={expA} sub={`예산 ${formatWon(expB)}`} tone="expense" />
        <Summary label="잔액 (수입-지출)" value={inc.a - expA} sub={`예산 기준 ${formatWon(inc.b - expB)}`} />
        <Summary label="지출 예산 오차" value={expB - expA} sub={expB - expA >= 0 ? '예산 안에서 썼어요' : '예산을 넘었어요'} tone={expB - expA >= 0 ? 'income' : 'expense'} />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <div className="space-y-4">
          <SectionTable title={`${GROUP_LABEL.income}`} data={inc} income onBudget={setBudget} onHide={hideCategory} onRestore={restoreCategory} onOpen={setDetail} note={noteOf('income')} onNote={(t) => saveNote('income', t)} noteBudget={noteOf('income', 'budget')} onNoteBudget={(t) => saveNote('income', t, 'budget')} month={month} />
          <SectionTable title={`${GROUP_LABEL.fixed}`} data={fix} onBudget={setBudget} onHide={hideCategory} onRestore={restoreCategory} onOpen={setDetail} note={noteOf('fixed')} onNote={(t) => saveNote('fixed', t)} noteBudget={noteOf('fixed', 'budget')} onNoteBudget={(t) => saveNote('fixed', t, 'budget')} month={month} />
        </div>
        <div className="space-y-4">
          <SectionTable title={`${GROUP_LABEL.variable}`} data={vari} onBudget={setBudget} onHide={hideCategory} onRestore={restoreCategory} onOpen={setDetail} note={noteOf('variable')} onNote={(t) => saveNote('variable', t)} noteBudget={noteOf('variable', 'budget')} onNoteBudget={(t) => saveNote('variable', t, 'budget')} month={month} />
          <Card className="flex items-center justify-between bg-foreground px-5 py-4 text-background">
            <span className="font-bold">지출 총계</span>
            <span className="num text-right text-sm"><span className="opacity-60">예산 {formatWon(expB)} · </span><b className="text-lg">{formatWon(expA)}</b></span>
          </Card>
        </div>
      </div>

      <div className="mt-4"><MonthReviewEditor key={month} month={month} value={review} auto={weeklyAuto} onSave={saveReview} /></div>

      <Sheet open={!!detail} onOpenChange={(o) => !o && setDetail(null)} title={`${detail?.name ?? ''} · ${monthLabel(month)}`} description={`${detailTx.length}건 · 합계 ${formatWon(sum(detailTx.map((t) => t.amount)))}`}>
        {detailTx.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">기록이 없어요</p>
          : detailTx.map((t) => <TxnRow key={t.id} t={t} cat={detail!} showDate onClick={() => setEdit(t)} />)}
      </Sheet>
      {exporting && (
        <div aria-hidden style={{ position: 'fixed', left: -10000, top: 0, pointerEvents: 'none' }}>
          <div ref={cardRef} style={{ width: 720 }}>
            <MonthShareCard month={month} donut={donutRows} advice={advice} review={review} sections={[
              { key: 'income', title: '수입', income: true, note: noteOf('income'), budgetNote: noteOf('income', 'budget'), ...inc },
              { key: 'fixed', title: '고정 지출', note: noteOf('fixed'), budgetNote: noteOf('fixed', 'budget'), ...fix },
              { key: 'variable', title: '변동 지출', note: noteOf('variable'), budgetNote: noteOf('variable', 'budget'), ...vari },
            ]} />
          </div>
        </div>
      )}
      <Sheet open={chart} onOpenChange={setChart} title={`${monthLabel(month)} 지출 비율`} description="항목별 지출이 이번 달 전체에서 차지하는 비율이에요">
        <CategoryDonut rows={donutRows} total={expA} />
      </Sheet>
      <Sheet open={adviceOpen} onOpenChange={setAdviceOpen} title={`${monthLabel(month)} AI 조언`} description="지난달과 예산을 기준으로 자동으로 정리했어요">
        {advice.empty ? <p className="py-8 text-center text-sm text-muted-foreground">이번 달 기록이 없어서 조언을 드릴 수 없어요</p> : (
          <div className="space-y-5 pb-2">
            <AdviceList title="잘한 점" tone="income" items={advice.good} />
            <AdviceList title="개선할 점" tone="expense" items={advice.improve} />
            <AdviceList title="다음 달에 해볼 것" tone="income" items={advice.next} />
          </div>
        )}
      </Sheet>
      <TxnEditor open={!!edit} onOpenChange={(o) => !o && setEdit(null)} txn={edit} />
    </>
  );
}

function AdviceList({ title, tone, items }: { title: string; tone: 'income' | 'expense'; items: string[] }) {
  return (
    <section>
      <h3 className={cn('mb-2 text-sm font-extrabold', tone === 'income' ? 'text-income' : 'text-expense')}>{title}</h3>
      <ul className="space-y-2">
        {items.map((t) => (
          <li key={t} className="rounded-xl bg-muted/50 px-4 py-2.5 text-sm leading-relaxed">{t}</li>
        ))}
      </ul>
    </section>
  );
}

function Summary({ label, value, sub, tone }: { label: string; value: number; sub: string; tone?: 'income' | 'expense' }) {
  return (
    <Card className="px-4 py-4 sm:px-5">
      <p className="text-xs font-semibold text-muted-foreground">{label}</p>
      <p className={cn('num mt-1 truncate text-lg font-extrabold sm:text-2xl', tone === 'income' && 'text-positive', tone === 'expense' && 'text-expense')}>{formatWon(value)}</p>
      <p className="mt-0.5 truncate text-xs text-muted-foreground">{sub}</p>
    </Card>
  );
}

function SectionTable({ title, data, income, onBudget, onHide, onRestore, onOpen, note, onNote, noteBudget, onNoteBudget, month }: {
  title: string; data: { rows: { c: Category; budget: number; actual: number }[]; hidden: Category[]; b: number; a: number }; income?: boolean;
  onBudget(c: Category, v: number | null): void; onHide(c: Category): void; onRestore(c: Category): void; onOpen(c: Category): void;
  note: string; onNote(text: string): void; noteBudget: string; onNoteBudget(text: string): void; month: YM;
}) {
  // 엑셀과 동일: 수입 오차 = 실제-예산, 지출 오차 = 예산-실제 (양수면 좋음)
  const diff = (b: number, a: number) => (income ? a - b : b - a);
  return (
    <Card className="overflow-hidden">
      <table className="w-full text-[13px] sm:text-sm">
        <thead>
          <tr className="border-b border-border/60 bg-muted/40 text-xs text-muted-foreground">
            <th className="whitespace-nowrap px-3 py-3 text-left font-bold text-foreground sm:px-4">{title}</th>
            <th className="w-[28%] px-2 py-3 text-right font-bold">예산</th>
            <th className="w-[24%] px-2 py-3 text-right font-bold">{income ? '수입' : '지출'}</th>
            <th className="hidden w-[22%] px-4 py-3 text-right font-bold sm:table-cell">오차</th>
            <th className="w-10 px-1 py-3"><span className="sr-only">숨기기</span></th>
          </tr>
        </thead>
        <tbody>
          {data.rows.map(({ c, budget, actual }) => {
            const d = diff(budget, actual);
            return (
              <tr key={c.id} className="border-b border-border/40 last:border-0 hover:bg-muted/30">
                <td className="px-3 py-1.5 sm:px-4">
                  <button onClick={() => onOpen(c)} className="flex max-w-[8rem] items-center gap-2 text-left font-semibold hover:text-primary sm:max-w-none" title={c.name}>
                    <span className="size-2 shrink-0 rounded-full" style={{ background: c.color }} /><span className="truncate whitespace-nowrap">{c.name}</span>
                  </button>
                </td>
                <td className="px-1 py-1"><BudgetCell value={budget} onSave={(v) => onBudget(c, v)} /></td>
                <td className={cn('num px-3 py-1.5 text-right font-semibold sm:px-2', d < 0 && 'text-expense sm:text-foreground')}>
                  <button onClick={() => onOpen(c)} className="hover:text-primary">{actual.toLocaleString('ko-KR')}</button>
                </td>
                <td className={cn('num hidden px-3 py-1.5 text-right text-xs font-semibold sm:table-cell sm:px-4', d < 0 ? 'text-expense' : d > 0 ? 'text-positive' : 'text-muted-foreground')}>
                  {d === 0 ? '0' : `${d > 0 ? '+' : ''}${d.toLocaleString('ko-KR')}`}
                </td>
                <td className="px-1 py-1.5 text-center">
                  {(
                    <button aria-label={`${c.name} 숨기기`} title="이번 달에서 숨기기" onClick={() => {
                      if (confirm(`${c.name}을(를) 이번 달 월말정산에서 숨길까요?\n거래 기록과 다른 달은 그대로 남아요.`)) onHide(c);
                    }} className="rounded-md p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive">
                      <Trash2 className="size-4" />
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="bg-muted/40 font-bold">
            <td className="whitespace-nowrap px-3 py-3 sm:px-4">총계</td>
            <td className="num px-3 py-3 text-right">{data.b.toLocaleString('ko-KR')}</td>
            <td className="num px-2 py-3 text-right">{data.a.toLocaleString('ko-KR')}</td>
            <td className={cn('num hidden px-4 py-3 text-right text-xs sm:table-cell', diff(data.b, data.a) < 0 ? 'text-expense' : 'text-positive')}>{diff(data.b, data.a).toLocaleString('ko-KR')}</td>
          </tr>
        </tfoot>
      </table>
      {data.hidden.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-t border-border/60 px-3 py-2 text-xs text-muted-foreground sm:px-4">
          <span>이번 달 숨긴 항목</span>
          {data.hidden.map((c) => (
            <button key={c.id} onClick={() => onRestore(c)} className="rounded-full border border-border px-2 py-0.5 font-semibold hover:text-primary">{c.name} 다시 보기</button>
          ))}
        </div>
      )}
      <NoteBox key={`${month}-budget`} value={noteBudget} onSave={onNoteBudget} label={`${title} 예산 피드백`} />
      <NoteBox key={`${month}-settle`} value={note} onSave={onNote} label={`${title} 정산 피드백`} />
    </Card>
  );
}

function NoteBox({ value, onSave, label }: { value: string; onSave(text: string): void; label: string }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return (
    <div className="border-t border-border/60 px-3 py-2 sm:px-4">
      <p className="px-2 pt-1 text-xs font-bold text-muted-foreground">{label}</p>
      <textarea aria-label={label} placeholder="피드백을 남겨 보세요 (칸을 벗어나면 저장)" rows={2} value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => { if (text.trim() !== value.trim()) onSave(text); }}
        className="w-full resize-none rounded-lg bg-transparent px-2 py-1.5 text-sm outline-none placeholder:text-muted-foreground focus:bg-muted/40" />
    </div>
  );
}

function BudgetCell({ value, onSave }: { value: number; onSave(v: number | null): void }) {
  const [text, setText] = useState<string | null>(null);
  const invalid = text != null && text.trim() !== '' && safeParseWon(text) == null;
  return (
    <input inputMode="numeric" aria-label="예산"
      value={text ?? (value ? value.toLocaleString('ko-KR') : '')}
      placeholder="0"
      onFocus={(e) => { setText(value ? String(value) : ''); requestAnimationFrame(() => e.target.select()); }}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        if (text != null && !invalid) {
          const v = text.trim() === '' ? null : safeParseWon(text);
          if ((v ?? 0) !== value) onSave(v);
        } else if (invalid) toast.error('예산 금액을 확인해 주세요.');
        setText(null);
      }}
      onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') { setText(null); (e.target as HTMLInputElement).blur(); } }}
      className={cn('num w-full rounded-lg border border-transparent bg-transparent px-2 py-1 text-right text-muted-foreground outline-none hover:border-border focus:border-primary focus:bg-card focus:text-foreground', invalid && 'border-destructive')} />
  );
}
