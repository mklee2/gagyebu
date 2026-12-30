import { useState } from 'react';
import { toast } from 'sonner';
import { Save, Wand2 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { safeParseWon } from '@/lib/money';
import type { MonthReview, WeekReview } from '@/lib/types';
import type { YM } from '@/lib/date';
import { cn } from '@/lib/utils';

const WEEKS = [1, 2, 3, 4, 5];

interface Draft {
  summary: string;
  weeks: { noSpend: string; diff: string; dining: string }[];
  best: { title: string; amount: string; text: string };
  worst: { title: string; amount: string; text: string };
}

const toStr = (n: number | null) => (n == null ? '' : String(n));

function fromReview(r: MonthReview | undefined): Draft {
  const byWeek = new Map((r?.weeks ?? []).map((w) => [w.week, w]));
  const week = (w: number) => {
    const x = byWeek.get(w);
    return { noSpend: toStr(x?.noSpend ?? null), diff: toStr(x?.diff ?? null), dining: toStr(x?.dining ?? null) };
  };
  return {
    summary: r?.summary ?? '',
    weeks: WEEKS.map(week),
    best: { title: r?.best.title ?? '', amount: r?.best.amount != null ? String(r.best.amount) : '', text: r?.best.text ?? '' },
    worst: { title: r?.worst.title ?? '', amount: r?.worst.amount != null ? String(r.worst.amount) : '', text: r?.worst.text ?? '' },
  };
}

/** 빈칸은 null, 정수(음수 가능)만 허용 */
function parseSigned(s: string): number | null | 'bad' {
  const t = s.replace(/,/g, '').trim();
  if (t === '') return null;
  if (!/^-?\d+$/.test(t)) return 'bad';
  const n = Number(t);
  return Number.isSafeInteger(n) ? n : 'bad';
}

/** 원 단위 금액은 양수만 */
function parseAmount(s: string): number | null | 'bad' {
  if (s.trim() === '') return null;
  const n = safeParseWon(s);
  return n == null ? 'bad' : n;
}

export function MonthReviewEditor({ month, value, auto, onSave }: {
  month: YM; value: MonthReview | undefined; auto: WeekReview[]; onSave(r: MonthReview | null): void;
}) {
  const [draft, setDraft] = useState<Draft>(() => fromReview(value));

  /** 주간정산 계산값으로 주차 칸을 채운다. 저장은 사용자가 직접 누른다. */
  const fillFromWeekly = () => {
    const byWeek = new Map(auto.map((w) => [w.week, w]));
    setDraft((d) => ({
      ...d,
      weeks: WEEKS.map((w, i) => {
        const a = byWeek.get(w);
        return a ? { noSpend: toStr(a.noSpend), diff: toStr(a.diff), dining: toStr(a.dining) } : d.weeks[i];
      }),
    }));
    toast.success('주간정산 값으로 채웠어요. 확인 후 저장하세요.');
  };

  const save = () => {
    const weeks: WeekReview[] = [];
    for (let i = 0; i < WEEKS.length; i++) {
      const w = draft.weeks[i];
      const noSpend = parseSigned(w.noSpend);
      const diff = parseSigned(w.diff);
      const dining = parseSigned(w.dining);
      if (noSpend === 'bad' || diff === 'bad' || dining === 'bad') return toast.error(`${WEEKS[i]}주차 숫자를 확인해 주세요.`);
      weeks.push({ week: WEEKS[i], noSpend, diff, dining });
    }
    const bestAmt = parseAmount(draft.best.amount);
    const worstAmt = parseAmount(draft.worst.amount);
    if (bestAmt === 'bad' || worstAmt === 'bad') return toast.error('베스트·워스트 금액을 확인해 주세요.');
    const review: MonthReview = {
      id: month,
      month,
      summary: draft.summary.trim(),
      weeks,
      best: { title: draft.best.title.trim(), amount: bestAmt, text: draft.best.text.trim() },
      worst: { title: draft.worst.title.trim(), amount: worstAmt, text: draft.worst.text.trim() },
    };
    const empty = !review.summary && weeks.every((w) => w.noSpend == null && w.diff == null && w.dining == null)
      && !review.best.title && review.best.amount == null && !review.best.text
      && !review.worst.title && review.worst.amount == null && !review.worst.text;
    onSave(empty ? null : review);
    toast.success('월말 회고를 저장했어요');
  };

  const setWeek = (i: number, k: keyof Draft['weeks'][number], v: string) =>
    setDraft((d) => ({ ...d, weeks: d.weeks.map((w, j) => (j === i ? { ...w, [k]: v } : w)) }));

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-2">
        <CardTitle>월말 회고</CardTitle>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={fillFromWeekly}><Wand2 /> 주간정산에서 채우기</Button>
          <Button size="sm" onClick={save}><Save /> 저장</Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        <div>
          <Label htmlFor="rv-summary">총평</Label>
          <textarea id="rv-summary" rows={3} value={draft.summary} placeholder="이번 달을 한 줄씩 돌아보세요"
            onChange={(e) => setDraft((d) => ({ ...d, summary: e.target.value }))}
            className="mt-1 w-full resize-y rounded-xl border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary" />
        </div>

        <div>
          <p className="mb-2 text-sm font-bold">주차별 기록</p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[32rem] text-sm">
              <thead>
                <tr className="text-xs text-muted-foreground">
                  <th className="px-2 py-1 text-left font-semibold">주차</th>
                  <th className="px-2 py-1 text-right font-semibold">무지출 데이(회)</th>
                  <th className="px-2 py-1 text-right font-semibold">주간 정산 차액(원)</th>
                  <th className="px-2 py-1 text-right font-semibold">외식·배달(회)</th>
                </tr>
              </thead>
              <tbody>
                {WEEKS.map((w, i) => (
                  <tr key={w} className="border-t border-border/50">
                    <td className="px-2 py-1.5 font-semibold">{w}주차</td>
                    {(['noSpend', 'diff', 'dining'] as const).map((k) => (
                      <td key={k} className="px-1 py-1">
                        <input inputMode="numeric" aria-label={`${w}주차 ${k}`} value={draft.weeks[i][k]} placeholder="-"
                          onChange={(e) => setWeek(i, k, e.target.value)}
                          className="num w-full rounded-lg border border-input bg-background px-2 py-1 text-right outline-none focus:border-primary" />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">주간 정산 차액은 플러스(+)나 마이너스(-)로 입력해요. 비워 둔 칸은 표시하지 않아요.</p>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <HighlightEditor title="베스트 지출" tone="income" value={draft.best} onChange={(best) => setDraft((d) => ({ ...d, best }))} />
          <HighlightEditor title="워스트 지출" tone="expense" value={draft.worst} onChange={(worst) => setDraft((d) => ({ ...d, worst }))} />
        </div>
      </CardContent>
    </Card>
  );
}

export function HighlightEditor({ title, tone, value, onChange }: {
  title: string; tone: 'income' | 'expense';
  value: { title: string; amount: string; text: string };
  onChange(v: { title: string; amount: string; text: string }): void;
}) {
  return (
    <div className={cn('space-y-2 rounded-2xl border-l-4 bg-muted/40 p-4', tone === 'income' ? 'border-l-positive' : 'border-l-expense')}>
      <p className={cn('text-sm font-extrabold', tone === 'income' ? 'text-positive' : 'text-expense')}>{title}</p>
      <Input aria-label={`${title} 항목`} placeholder="항목 (예: 27 모의투자 멤버십)" value={value.title} onChange={(e) => onChange({ ...value, title: e.target.value })} />
      <Input aria-label={`${title} 금액`} inputMode="numeric" placeholder="금액 (원)" value={value.amount} onChange={(e) => onChange({ ...value, amount: e.target.value })} />
      <textarea aria-label={`${title} 설명`} rows={3} placeholder="이유나 느낀 점" value={value.text}
        onChange={(e) => onChange({ ...value, text: e.target.value })}
        className="w-full resize-y rounded-xl border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary" />
    </div>
  );
}
