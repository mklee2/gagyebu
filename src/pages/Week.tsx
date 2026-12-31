import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarCheck, ChevronLeft, ChevronRight, Download, LayoutGrid, Plus, Table2, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { WeekShareCard } from '@/components/share/WeekShareCard';
import { WeekHighlightEditor } from '@/components/WeekHighlightEditor';
import { askMaskAmounts, nextPaint, renderToPngBlob, saveOrShare } from '@/lib/exportImage';
import { PageHeader } from '@/components/Layout';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/input';
import { Sheet } from '@/components/ui/dialog';
import { AmountInput } from '@/components/AmountInput';
import { TxnEditor } from '@/components/TxnEditor';
import { useStore } from '@/store/store';
import { useUI } from '@/store/ui';
import { useCategories, useTxnsByDate } from '@/store/selectors';
import { addDays, DOW, fromISO, today, weekDays, weekLabel, weekStart, type ISODate } from '@/lib/date';
import { formatWon, sum, sumBy } from '@/lib/money';
import { uid, type MealSlot, type Plan, type Txn, type WeekHighlight } from '@/lib/types';
import { cn } from '@/lib/utils';

const SLOTS: { slot: MealSlot; label: string }[] = [
  { slot: 'lunch', label: '점심' },
  { slot: 'dinner', label: '저녁' },
];

export default function WeekPage() {
  const { week, setWeek } = useUI();
  const days = useMemo(() => weekDays(week), [week]);
  const txByDate = useTxnsByDate();
  const plans = useStore((s) => s.data.plans);
  const { byId } = useCategories();
  const [view, setView] = useState<'cards' | 'table'>('cards');
  const [selected, setSelected] = useState<ISODate>(() => (days.includes(today()) ? today() : days[0]));
  const [editTxn, setEditTxn] = useState<{ txn?: Txn | null; date?: ISODate } | null>(null);
  const [editPlan, setEditPlan] = useState<{ plan?: Plan; date: ISODate } | null>(null);
  const meals = useStore((s) => s.data.meals);
  const events = useStore((s) => s.data.events);
  const [exporting, setExporting] = useState(false);
  const [mask, setMask] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!exporting) return;
    (async () => {
      try {
        await nextPaint();
        const blob = await renderToPngBlob(cardRef.current!, { mask });
        const r = await saveOrShare(blob, `주간정산-${days[0]}.png`);
        if (r === 'downloaded') toast.success('이미지를 저장했어요');
        if (r === 'shared') toast.success('공유 창을 열었어요');
      } catch (e) {
        console.error(e);
        toast.error('이미지를 만들지 못했어요');
      } finally {
        setExporting(false);
      }
    })();
  }, [exporting, days, mask]);

  const weekTx = useMemo(() => days.flatMap((d) => (txByDate.get(d) ?? []).filter((t) => byId.get(t.categoryId)?.group !== 'income')), [days, txByDate, byId]);
  const weekPlans = useMemo(() => plans.filter((p) => p.date >= days[0] && p.date <= days[6]), [plans, days]);
  const weekHighlights = useStore((s) => s.data.weekHighlights);
  const upsert = useStore((s) => s.upsert);
  const remove = useStore((s) => s.remove);
  const highlight = weekHighlights.find((h) => h.id === days[0]);
  const saveHighlight = (v: WeekHighlight | null) => {
    if (v == null) remove('weekHighlight', [days[0]]);
    else upsert('weekHighlight', [v]);
  };
  const planTotal = sumBy(weekPlans, (p) => p.amount);
  const spent = sumBy(weekTx, (t) => t.amount);

  const go = (n: number) => {
    const w = addDays(week, n * 7);
    setWeek(w);
    setSelected(weekDays(w).includes(today()) ? today() : w);
  };

  return (
    <>
      <PageHeader title={weekLabel(week)} subtitle={`${fromISO(days[0]).getMonth() + 1}월 ${fromISO(days[0]).getDate()}일 ~ ${fromISO(days[6]).getMonth() + 1}월 ${fromISO(days[6]).getDate()}일 · 식단과 예산`}
        right={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => { setMask(askMaskAmounts()); setExporting(true); }} disabled={exporting}><Download /> 이미지 저장</Button>
            <div className="hidden rounded-xl border border-border/60 bg-card p-1 shadow-sm md:flex">
              <Button variant={view === 'cards' ? 'secondary' : 'ghost'} size="sm" onClick={() => setView('cards')}><LayoutGrid /> 요일</Button>
              <Button variant={view === 'table' ? 'secondary' : 'ghost'} size="sm" onClick={() => setView('table')}><Table2 /> 항목표</Button>
            </div>
            <div className="flex items-center gap-1 rounded-xl border border-border/60 bg-card p-1 shadow-sm">
              <Button variant="ghost" size="iconSm" aria-label="이전 주" onClick={() => go(-1)}><ChevronLeft /></Button>
              <Button variant="ghost" size="sm" onClick={() => { setWeek(weekStart(today())); setSelected(today()); }}>이번 주</Button>
              <Button variant="ghost" size="iconSm" aria-label="다음 주" onClick={() => go(1)}><ChevronRight /></Button>
            </div>
          </div>
        } />

      <div className="mb-4 grid grid-cols-3 gap-2 sm:gap-4">
        <Stat label="계획(예산)" value={formatWon(planTotal)} />
        <Stat label="실제 지출" value={formatWon(spent)} />
        <Stat label={planTotal - spent >= 0 ? '남은 예산' : '예산 초과'} value={formatWon(Math.abs(planTotal - spent))} tone={planTotal - spent >= 0 ? 'good' : 'bad'} />
      </div>

      {/* 모바일: 요일 선택 */}
      <div className="mb-3 grid grid-cols-7 gap-1 md:hidden">
        {days.map((d, i) => {
          const dayTotal = sumBy((txByDate.get(d) ?? []).filter((t) => byId.get(t.categoryId)?.group !== 'income'), (t) => t.amount);
          return (
            <button key={d} onClick={() => setSelected(d)}
              className={cn('flex flex-col items-center rounded-xl py-2 text-xs font-semibold transition', selected === d ? 'bg-primary text-primary-foreground shadow-md shadow-primary/30' : 'bg-card text-muted-foreground')}>
              <span className={cn(selected !== d && i === 0 && 'text-rose-500', selected !== d && i === 6 && 'text-sky-500')}>{DOW[i]}</span>
              <span className="text-base font-bold">{fromISO(d).getDate()}</span>
              <span className={cn('mt-0.5 size-1.5 rounded-full', dayTotal ? (selected === d ? 'bg-white' : 'bg-primary') : 'bg-transparent')} />
            </button>
          );
        })}
      </div>

      {view === 'table' ? (
        <WeekTable days={days} weekTx={weekTx} onEdit={(t) => setEditTxn({ txn: t })} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-7">
          {days.map((d) => (
            <div key={d} className={cn(selected === d ? 'block' : 'hidden', 'md:block')}>
              <DayCard date={d} txns={(txByDate.get(d) ?? [])} plans={weekPlans.filter((p) => p.date === d)}
                onAddTxn={() => setEditTxn({ date: d })} onEditTxn={(t) => setEditTxn({ txn: t })}
                onAddPlan={() => setEditPlan({ date: d })} onEditPlan={(p) => setEditPlan({ plan: p, date: d })} />
            </div>
          ))}
        </div>
      )}
      <div className="mt-4">
        <WeekHighlightEditor key={days[0]} weekStart={days[0]} value={highlight} onSave={saveHighlight} />
      </div>
      {exporting && (
        <div aria-hidden style={{ position: 'fixed', left: -10000, top: 0, pointerEvents: 'none' }}>
          <div ref={cardRef} style={{ width: 720 }}>
            <WeekShareCard week={week} days={days} txByDate={txByDate} byId={byId} meals={meals} events={events} plans={weekPlans} highlight={highlight} />
          </div>
        </div>
      )}
      <TxnEditor open={!!editTxn} onOpenChange={(o) => !o && setEditTxn(null)} txn={editTxn?.txn} defaultDate={editTxn?.date} />
      <PlanEditor target={editPlan} onClose={() => setEditPlan(null)} />
    </>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: 'good' | 'bad' }) {
  return (
    <Card className="px-3 py-3 sm:px-5 sm:py-4">
      <p className="text-[11px] font-semibold text-muted-foreground sm:text-xs">{label}</p>
      <p className={cn('num mt-1 text-[13px] font-extrabold tracking-tight sm:text-xl', tone === 'good' && 'text-income', tone === 'bad' && 'text-expense')}>{value}</p>
    </Card>
  );
}

function DayCard({ date, txns, plans, onAddTxn, onEditTxn, onAddPlan, onEditPlan }: {
  date: ISODate; txns: Txn[]; plans: Plan[]; onAddTxn(): void; onEditTxn(t: Txn): void; onAddPlan(): void; onEditPlan(p: Plan): void;
}) {
  const meals = useStore((s) => s.data.meals);
  const events = useStore((s) => s.data.events);
  const upsert = useStore((s) => s.upsert);
  const remove = useStore((s) => s.remove);
  const { byId } = useCategories();
  const d = fromISO(date);
  const isToday = date === today();
  const expenses = txns.filter((t) => byId.get(t.categoryId)?.group !== 'income');
  const incomes = txns.filter((t) => byId.get(t.categoryId)?.group === 'income');
  const total = sumBy(expenses, (t) => t.amount);
  const planTotal = sumBy(plans, (p) => p.amount);
  const ev = events.find((e) => e.date === date);

  const saveMeal = (slot: MealSlot, text: string) => {
    const id = `${date}:${slot}`;
    const cur = meals.find((m) => m.id === id);
    if ((cur?.text ?? '') === text.trim()) return;
    if (!text.trim()) remove('meal', [id]);
    else upsert('meal', [{ id, date, slot, text: text.trim() }]);
  };
  const saveEvent = (text: string) => {
    if ((ev?.text ?? '') === text.trim()) return;
    if (!text.trim()) remove('event', [date]);
    else upsert('event', [{ id: date, date, text: text.trim() }]);
  };

  return (
    <Card className={cn('flex h-full flex-col overflow-hidden', isToday && 'ring-2 ring-primary/60')}>
      <div className={cn('flex items-center justify-between px-4 py-3', isToday ? 'bg-accent' : 'bg-muted/40')}>
        <div className="flex items-baseline gap-2">
          <span className="text-xl font-extrabold num">{d.getDate()}</span>
          <span className={cn('text-sm font-bold', d.getDay() === 0 && 'text-rose-500', d.getDay() === 6 && 'text-sky-500')}>{DOW[d.getDay()]}요일</span>
          {isToday && <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold text-primary-foreground">오늘</span>}
        </div>
        <span className="num text-sm font-bold">{formatWon(total)}</span>
      </div>
      <div className="flex flex-1 flex-col gap-3 p-3">
        <div className="space-y-1.5">
          {SLOTS.map(({ slot, label }) => (
            <InlineField key={slot} label={label} value={meals.find((m) => m.id === `${date}:${slot}`)?.text ?? ''} onSave={(v) => saveMeal(slot, v)} placeholder="메뉴 입력" />
          ))}
          <InlineField label="일정" value={ev?.text ?? ''} onSave={saveEvent} placeholder="이벤트" />
        </div>

        <section>
          <div className="mb-1 flex items-center justify-between">
            <h4 className="flex items-center gap-1 text-xs font-bold text-muted-foreground"><CalendarCheck className="size-3.5" />계획 <span className="num">{planTotal ? formatWon(planTotal) : ''}</span></h4>
            <button onClick={onAddPlan} className="rounded-md p-1 text-muted-foreground hover:bg-muted" aria-label="계획 추가"><Plus className="size-3.5" /></button>
          </div>
          {plans.length === 0 ? <p className="text-xs text-muted-foreground/60">—</p> : (
            <ul className="space-y-0.5">
              {plans.map((p) => (
                <li key={p.id}>
                  <button onClick={() => onEditPlan(p)} className="flex w-full justify-between gap-2 rounded-md px-1.5 py-1 text-left text-[13px] hover:bg-muted">
                    <span className="truncate text-muted-foreground">{p.memo || '계획'}</span>
                    <span className="num shrink-0 font-semibold">{p.amount ? formatWon(p.amount) : ''}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="flex-1">
          <div className="mb-1 flex items-center justify-between">
            <h4 className="text-xs font-bold text-muted-foreground">지출 {expenses.length ? `${expenses.length}건` : ''}</h4>
            <button onClick={onAddTxn} className="rounded-md p-1 text-muted-foreground hover:bg-muted" aria-label="지출 추가"><Plus className="size-3.5" /></button>
          </div>
          {expenses.length === 0 && incomes.length === 0 ? <p className="text-xs text-muted-foreground/60">무지출</p> : (
            <ul className="space-y-0.5">
              {[...expenses, ...incomes].map((t) => {
                const c = byId.get(t.categoryId);
                return (
                  <li key={t.id}>
                    <button onClick={() => onEditTxn(t)} className="flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left text-[13px] hover:bg-muted">
                      <span className="size-2 shrink-0 rounded-full" style={{ background: c?.color }} />
                      <span className="min-w-0 flex-1 truncate">{t.memo || c?.name}<span className="ml-1 text-[11px] text-muted-foreground">{t.memo ? c?.name : ''}</span></span>
                      <span className={cn('num shrink-0 font-semibold', c?.group === 'income' && 'text-income')}>{c?.group === 'income' ? '+' : ''}{formatWon(t.amount)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </Card>
  );
}

function InlineField({ label, value, onSave, placeholder, icon }: { label: string; value: string; onSave(v: string): void; placeholder: string; icon?: React.ReactNode }) {
  const [v, setV] = useState(value);
  const [focus, setFocus] = useState(false);
  const shown = focus ? v : value;
  return (
    <label className="flex items-start gap-2 rounded-lg bg-muted/50 px-2 py-1.5 focus-within:bg-accent/60">
      <span className="mt-0.5 flex w-8 shrink-0 items-center gap-0.5 text-[11px] font-bold text-muted-foreground">{icon}{label}</span>
      <textarea rows={1} value={shown} placeholder={placeholder}
        onFocus={() => { setV(value); setFocus(true); }}
        onChange={(e) => setV(e.target.value)}
        onBlur={() => { setFocus(false); onSave(v); }}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); (e.target as HTMLTextAreaElement).blur(); } }}
        className="field-sizing-content min-h-5 w-full resize-none bg-transparent text-[13px] leading-5 outline-none placeholder:text-muted-foreground/50" />
    </label>
  );
}

function PlanEditor({ target, onClose }: { target: { plan?: Plan; date: ISODate } | null; onClose(): void }) {
  const upsert = useStore((s) => s.upsert);
  const remove = useStore((s) => s.remove);
  const [memo, setMemo] = useState('');
  const [amount, setAmount] = useState<number | null>(null);
  const [date, setDate] = useState('');
  const [key, setKey] = useState<unknown>(null);
  if (target !== key) {
    setKey(target);
    setMemo(target?.plan?.memo ?? '');
    setAmount(target?.plan?.amount ?? null);
    setDate(target?.plan?.date ?? target?.date ?? '');
  }
  const save = () => {
    if (!memo.trim() && !amount) return toast.error('내용이나 금액을 입력해 주세요.');
    upsert('plan', [{ id: target?.plan?.id ?? uid(), date, memo: memo.trim(), amount: amount ?? 0 }]);
    onClose();
  };
  return (
    <Sheet open={!!target} onOpenChange={(o) => !o && onClose()} title={target?.plan ? '계획 수정' : '예산 계획 추가'} description="이 날 쓸 예정인 금액을 적어 두세요 (예: 무지출데이, 병원비 5만)"
      footer={<>
        {target?.plan && <Button variant="ghost" size="icon" className="text-destructive" aria-label="삭제" onClick={() => { remove('plan', [target.plan!.id]); onClose(); }}><Trash2 /></Button>}
        <Button className="flex-1" size="lg" onClick={save}>저장</Button>
      </>}>
      <div className="space-y-3">
        <AmountInput value={amount} onChange={setAmount} autoFocus />
        <div className="grid grid-cols-[1fr_1.4fr] gap-3">
          <div><Label>날짜</Label><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
          <div><Label>내용</Label><Input value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="예: 장보기" onKeyDown={(e) => e.key === 'Enter' && save()} /></div>
        </div>
      </div>
    </Sheet>
  );
}

/** 엑셀 주간 시트와 같은 '항목 × 요일' 표 */
function WeekTable({ days, weekTx, onEdit }: { days: ISODate[]; weekTx: Txn[]; onEdit(t: Txn): void }) {
  const { list } = useCategories();
  const rows = list.filter((c) => c.group !== 'income').map((c) => ({ c, cells: days.map((d) => weekTx.filter((t) => t.categoryId === c.id && t.date === d)) }))
    .filter((r) => r.cells.some((x) => x.length));
  const dayTotals = days.map((d) => sumBy(weekTx.filter((t) => t.date === d), (t) => t.amount));
  return (
    <Card className="overflow-x-auto">
      <table className="w-full min-w-[760px] text-sm">
        <thead>
          <tr className="border-b border-border/60 bg-muted/40 text-xs text-muted-foreground">
            <th className="px-4 py-3 text-left font-bold">항목</th>
            {days.map((d, i) => <th key={d} className={cn('px-2 py-3 text-right font-bold', i === 0 && 'text-rose-500', i === 6 && 'text-sky-500')}>{DOW[i]} {fromISO(d).getDate()}</th>)}
            <th className="px-4 py-3 text-right font-bold">합계</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && <tr><td colSpan={9} className="py-10 text-center text-muted-foreground">이번 주 지출이 없어요</td></tr>}
          {rows.map(({ c, cells }) => (
            <tr key={c.id} className="border-b border-border/40 hover:bg-muted/30">
              <td className="px-4 py-2 font-semibold"><span className="mr-2 inline-block size-2 rounded-full" style={{ background: c.color }} />{c.name}</td>
              {cells.map((ts, i) => (
                <td key={i} className="px-2 py-2 text-right align-top">
                  {ts.map((t) => (
                    <button key={t.id} onClick={() => onEdit(t)} className="block w-full rounded px-1 text-right hover:bg-accent" title={t.memo}>
                      <span className="num font-medium">{t.amount.toLocaleString('ko-KR')}</span>
                      {t.memo && <span className="block truncate text-[10px] text-muted-foreground">{t.memo}</span>}
                    </button>
                  ))}
                </td>
              ))}
              <td className="num px-4 py-2 text-right font-bold">{formatWon(sum(cells.flat().map((t) => t.amount)))}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="bg-muted/40 font-bold">
            <td className="px-4 py-3">총계</td>
            {dayTotals.map((v, i) => <td key={i} className="num px-2 py-3 text-right">{v ? v.toLocaleString('ko-KR') : '-'}</td>)}
            <td className="num px-4 py-3 text-right text-primary">{formatWon(sum(dayTotals))}</td>
          </tr>
        </tfoot>
      </table>
    </Card>
  );
}
