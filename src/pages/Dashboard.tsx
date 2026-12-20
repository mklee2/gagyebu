import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownRight, ArrowUpRight, ChevronRight, PiggyBank, UtensilsCrossed } from 'lucide-react';
import { PageHeader } from '@/components/Layout';
import { MonthPicker } from '@/components/MonthPicker';
import { Card, CardContent, CardHeader, CardTitle, Progress } from '@/components/ui/card';
import { IncomeExpenseChart } from '@/components/charts';
import { TxnRow } from '@/components/TxnRow';
import { TxnEditor } from '@/components/TxnEditor';
import { emptySummary, useCategories, useMonthIndex } from '@/store/selectors';
import { useStore } from '@/store/store';
import { useUI } from '@/store/ui';
import { addMonths, dayLabel, today, weekDays, weekStart, ymOf } from '@/lib/date';
import { formatWon } from '@/lib/money';
import type { Txn } from '@/lib/types';
import { cn } from '@/lib/utils';

export default function DashboardPage() {
  const { month, setMonth } = useUI();
  const idx = useMonthIndex();
  const { list, byId } = useCategories();
  const txns = useStore((s) => s.data.txns);
  const meals = useStore((s) => s.data.meals);
  const session = useStore((s) => s.session)!;
  const [edit, setEdit] = useState<Txn | null>(null);
  const m = idx.get(month) ?? emptySummary(month);
  const prev = idx.get(addMonths(month, -1));

  const trend = useMemo(() => Array.from({ length: 6 }, (_, i) => {
    const ym = addMonths(month, i - 5);
    const s = idx.get(ym);
    return { label: `${Number(ym.slice(5))}월`, 수입: s?.income ?? 0, 지출: s?.expense ?? 0 };
  }), [idx, month]);

  const budgetRows = useMemo(() => list.filter((c) => c.group !== 'income').map((c) => ({
    c, spent: m.byCategory.get(c.id) ?? 0, budget: m.budgetByCategory.get(c.id) ?? 0,
  })).filter((r) => r.spent || r.budget).sort((a, b) => (b.budget ? b.spent / b.budget : 2) - (a.budget ? a.spent / a.budget : 2) || b.spent - a.spent).slice(0, 8), [list, m]);

  const recent = useMemo(() => txns.filter((t) => ymOf(t.date) === month).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt).slice(0, 6), [txns, month]);

  const todayMeals = useMemo(() => {
    const days = weekDays(weekStart(today()));
    return days.map((d) => ({ d, lunch: meals.find((x) => x.date === d && x.slot === 'lunch')?.text, dinner: meals.find((x) => x.date === d && x.slot === 'dinner')?.text }));
  }, [meals]);

  const budgetTotal = m.budget.fixed + m.budget.variable;
  const diff = prev ? m.expense - prev.expense : null;

  return (
    <>
      <PageHeader title={`안녕하세요, ${session.displayName}님`} subtitle="이번 달 살림 현황이에요" right={<MonthPicker value={month} onChange={setMonth} />} />
      <div className="grid gap-4 md:grid-cols-3">
        <Card className="relative overflow-hidden border-0 bg-gradient-to-br from-indigo-500 via-indigo-500 to-violet-500 text-white md:col-span-1">
          <div className="absolute -right-8 -top-10 size-40 rounded-full bg-white/10" />
          <CardContent className="relative pt-5">
            <p className="flex items-center gap-1.5 text-sm font-semibold text-white/80"><PiggyBank className="size-4" /> 이번 달 남은 돈</p>
            <p className="num mt-2 text-[32px] font-extrabold leading-none tracking-tight">{formatWon(m.balance)}</p>
            <div className="mt-5 grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-xl bg-white/15 p-3"><p className="text-xs text-white/75">수입</p><p className="num font-bold">{formatWon(m.income)}</p></div>
              <div className="rounded-xl bg-white/15 p-3"><p className="text-xs text-white/75">지출</p><p className="num font-bold">{formatWon(m.expense)}</p></div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <p className="text-sm font-semibold text-muted-foreground">지출 예산 사용</p>
            <p className="num mt-2 text-2xl font-extrabold">{formatWon(m.expense)}<span className="ml-1 text-sm font-semibold text-muted-foreground">/ {formatWon(budgetTotal)}</span></p>
            <Progress className="mt-4 h-2.5" value={budgetTotal ? (m.expense / budgetTotal) * 100 : 0} color={m.expense > budgetTotal ? 'hsl(var(--expense))' : undefined} />
            <p className={cn('mt-2 text-sm font-semibold', budgetTotal - m.expense < 0 ? 'text-expense' : 'text-income')}>
              {budgetTotal - m.expense < 0 ? `${formatWon(m.expense - budgetTotal)} 초과` : `${formatWon(budgetTotal - m.expense)} 남음`}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="grid h-full grid-cols-2 gap-3 pt-5">
            <div><p className="text-sm font-semibold text-muted-foreground">고정 지출</p><p className="num mt-1 text-lg font-extrabold">{formatWon(m.fixed)}</p></div>
            <div><p className="text-sm font-semibold text-muted-foreground">변동 지출</p><p className="num mt-1 text-lg font-extrabold">{formatWon(m.variable)}</p></div>
            <div className="col-span-2 self-end rounded-xl bg-muted/70 p-3 text-sm">
              {diff == null ? <span className="text-muted-foreground">지난달 기록이 없어요</span> : (
                <span className="flex items-center gap-1.5 font-semibold">
                  {diff > 0 ? <ArrowUpRight className="size-4 text-expense" /> : <ArrowDownRight className="size-4 text-income" />}
                  지난달보다 <span className={cn('num', diff > 0 ? 'text-expense' : 'text-income')}>{formatWon(Math.abs(diff))}</span> {diff > 0 ? '더 썼어요' : '덜 썼어요'}
                </span>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader><CardTitle>최근 6개월 수입·지출</CardTitle></CardHeader>
          <CardContent><IncomeExpenseChart data={trend} /></CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>예산 대비 지출</CardTitle><Link to="/monthly" className="flex items-center text-xs font-semibold text-primary">정산 <ChevronRight className="size-3.5" /></Link></CardHeader>
          <CardContent className="space-y-3.5">
            {budgetRows.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">이번 달 기록이 아직 없어요</p>}
            {budgetRows.map(({ c, spent, budget }) => {
              const over = budget > 0 && spent > budget;
              return (
                <div key={c.id}>
                  <div className="mb-1 flex items-baseline justify-between text-sm">
                    <span className="flex items-center gap-2 font-semibold"><span className="size-2 rounded-full" style={{ background: c.color }} />{c.name}</span>
                    <span className="num text-xs text-muted-foreground"><b className={cn('text-sm', over ? 'text-expense' : 'text-foreground')}>{formatWon(spent)}</b> / {budget ? formatWon(budget) : '예산 없음'}</span>
                  </div>
                  <Progress value={budget ? (spent / budget) * 100 : 100} color={over ? 'hsl(var(--expense))' : budget ? undefined : 'hsl(var(--muted-foreground) / 0.35)'} />
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader><CardTitle>최근 기록</CardTitle><Link to="/txns" className="flex items-center text-xs font-semibold text-primary">전체 <ChevronRight className="size-3.5" /></Link></CardHeader>
          <CardContent className="px-2 sm:px-3">
            {recent.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">기록이 없어요. + 버튼으로 추가해 보세요</p>}
            {recent.map((t) => <TxnRow key={t.id} t={t} cat={byId.get(t.categoryId)} onClick={() => setEdit(t)} showDate />)}
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle className="flex items-center gap-2"><UtensilsCrossed className="size-4 text-primary" />이번 주 식단</CardTitle><Link to="/week" className="flex items-center text-xs font-semibold text-primary">주간 <ChevronRight className="size-3.5" /></Link></CardHeader>
          <CardContent>
            <ul className="divide-y divide-border/60">
              {todayMeals.map(({ d, lunch, dinner }) => (
                <li key={d} className={cn('flex gap-3 py-2 text-sm', d === today() && 'font-semibold')}>
                  <span className={cn('w-[4.5rem] shrink-0 whitespace-nowrap text-muted-foreground', d === today() && 'text-primary')}>{dayLabel(d)}</span>
                  <span className="min-w-0 flex-1 truncate">{[lunch && `점심 ${lunch.replace(/\n/g, ' ')}`, dinner && `저녁 ${dinner.replace(/\n/g, ' ')}`].filter(Boolean).join(' · ') || <span className="text-muted-foreground/60">—</span>}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
      <TxnEditor open={!!edit} onOpenChange={(o) => !o && setEdit(null)} txn={edit} />
    </>
  );
}
