import { useState } from 'react';
import { toast } from 'sonner';
import { Save } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { HighlightEditor } from '@/components/MonthReviewEditor';
import { safeParseWon } from '@/lib/money';
import type { Highlight, WeekHighlight } from '@/lib/types';
import type { ISODate } from '@/lib/date';

interface Draft {
  title: string;
  amount: string;
  text: string;
}

const toDraft = (h?: Highlight): Draft => ({
  title: h?.title ?? '',
  amount: h?.amount != null ? String(h.amount) : '',
  text: h?.text ?? '',
});

/** 금액이 비어 있으면 null, 잘못되면 'bad' */
function toHighlight(d: Draft): Highlight | 'bad' {
  if (d.amount.trim() === '') return { title: d.title.trim(), amount: null, text: d.text.trim() };
  const amount = safeParseWon(d.amount);
  if (amount == null) return 'bad';
  return { title: d.title.trim(), amount, text: d.text.trim() };
}

/** 주간정산의 베스트·워스트 지출 입력. 저장은 버튼을 눌러야 한다. */
export function WeekHighlightEditor({ weekStart, value, onSave }: {
  weekStart: ISODate; value: WeekHighlight | undefined; onSave(v: WeekHighlight | null): void;
}) {
  const [best, setBest] = useState<Draft>(() => toDraft(value?.best));
  const [worst, setWorst] = useState<Draft>(() => toDraft(value?.worst));

  const save = () => {
    const b = toHighlight(best);
    const w = toHighlight(worst);
    if (b === 'bad' || w === 'bad') return toast.error('금액을 확인해 주세요.');
    const blank = (h: Highlight) => !h.title && h.amount == null && !h.text;
    onSave(blank(b) && blank(w) ? null : { id: weekStart, best: b, worst: w });
    toast.success('베스트·워스트 지출을 저장했어요');
  };

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-2">
        <CardTitle>이번 주 베스트·워스트 지출</CardTitle>
        <Button size="sm" onClick={save}><Save /> 저장</Button>
      </CardHeader>
      <CardContent className="grid gap-4 md:grid-cols-2">
        <HighlightEditor title="베스트 지출" tone="income" value={best} onChange={setBest} />
        <HighlightEditor title="워스트 지출" tone="expense" value={worst} onChange={setWorst} />
      </CardContent>
    </Card>
  );
}
