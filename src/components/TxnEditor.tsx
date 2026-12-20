import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Trash2 } from 'lucide-react';
import { Sheet } from './ui/dialog';
import { Button } from './ui/button';
import { Input, Label } from './ui/input';
import { AmountInput } from './AmountInput';
import { useStore } from '@/store/store';
import { useCategories } from '@/store/selectors';
import { today, type ISODate } from '@/lib/date';
import { uid, type Txn } from '@/lib/types';
import { cn } from '@/lib/utils';
import { GROUP_LABEL } from '@/lib/defaults';

export function TxnEditor({ open, onOpenChange, txn, defaultDate, defaultCategoryId }: {
  open: boolean; onOpenChange: (o: boolean) => void; txn?: Txn | null; defaultDate?: ISODate; defaultCategoryId?: string;
}) {
  const upsert = useStore((s) => s.upsert);
  const remove = useStore((s) => s.remove);
  const { list, byId } = useCategories();
  const [kind, setKind] = useState<'expense' | 'income'>('expense');
  const [date, setDate] = useState(today());
  const [categoryId, setCategoryId] = useState('');
  const [amount, setAmount] = useState<number | null>(null);
  const [memo, setMemo] = useState('');

  useEffect(() => {
    if (!open) return;
    const cid = txn?.categoryId ?? defaultCategoryId ?? '';
    setKind(byId.get(cid)?.group === 'income' ? 'income' : 'expense');
    setDate(txn?.date ?? defaultDate ?? today());
    setCategoryId(cid);
    setAmount(txn?.amount ?? null);
    setMemo(txn?.memo ?? '');
  }, [open, txn, defaultDate, defaultCategoryId, byId]);

  const groups = useMemo(() => (kind === 'income' ? (['income'] as const) : (['variable', 'fixed'] as const)), [kind]);

  const save = (again = false) => {
    if (!categoryId) return toast.error('항목을 선택해 주세요.');
    if (amount == null || amount <= 0) return toast.error('금액을 입력해 주세요.');
    if (!date) return toast.error('날짜를 선택해 주세요.');
    upsert('txn', [{ id: txn?.id ?? uid(), date, categoryId, memo: memo.trim(), amount, source: txn?.source ?? 'manual', createdAt: txn?.createdAt || Date.now() }]);
    toast.success(txn ? '수정했어요' : '기록했어요');
    if (again) { setAmount(null); setMemo(''); } else onOpenChange(false);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={txn ? '기록 수정' : '새 기록'}
      footer={
        <>
          {txn ? (
            <Button variant="ghost" size="icon" className="text-destructive" aria-label="삭제"
              onClick={() => { if (confirm('이 기록을 삭제할까요?')) { remove('txn', [txn.id]); onOpenChange(false); toast.success('삭제했어요'); } }}>
              <Trash2 />
            </Button>
          ) : <Button variant="outline" onClick={() => save(true)}>저장 후 계속</Button>}
          <Button className="flex-1" size="lg" onClick={() => save()}>저장</Button>
        </>
      }>
      <form onSubmit={(e) => { e.preventDefault(); save(); }} className="space-y-4">
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
          {(['expense', 'income'] as const).map((k) => (
            <button key={k} type="button" onClick={() => { setKind(k); setCategoryId(''); }}
              className={cn('rounded-lg py-2 text-sm font-bold transition', kind === k ? 'bg-card shadow-sm ' + (k === 'income' ? 'text-income' : 'text-expense') : 'text-muted-foreground')}>
              {k === 'expense' ? '지출' : '수입'}
            </button>
          ))}
        </div>
        <AmountInput value={amount} onChange={setAmount} autoFocus={!txn} />
        <div className="grid grid-cols-[1fr_1.4fr] gap-3">
          <div><Label htmlFor="d">날짜</Label><Input id="d" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
          <div><Label htmlFor="m">내용</Label><Input id="m" value={memo} placeholder="예: 마트 장보기" onChange={(e) => setMemo(e.target.value)} /></div>
        </div>
        {groups.map((g) => (
          <div key={g}>
            <Label>{GROUP_LABEL[g]}</Label>
            <div className="flex flex-wrap gap-1.5">
              {list.filter((c) => c.group === g).map((c) => (
                <button key={c.id} type="button" onClick={() => setCategoryId(c.id)}
                  className={cn('flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] font-semibold transition',
                    categoryId === c.id ? 'border-transparent text-white shadow-sm' : 'border-border bg-card text-foreground/80 hover:bg-muted')}
                  style={categoryId === c.id ? { background: c.color } : undefined}>
                  {categoryId !== c.id && <span className="size-2 rounded-full" style={{ background: c.color }} />}
                  {c.name}
                </button>
              ))}
            </div>
          </div>
        ))}
        <button type="submit" className="hidden" />
      </form>
    </Sheet>
  );
}
