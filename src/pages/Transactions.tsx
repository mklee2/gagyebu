import { useDeferredValue, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { PageHeader } from '@/components/Layout';
import { MonthPicker } from '@/components/MonthPicker';
import { Card } from '@/components/ui/card';
import { Input, Select } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { TxnRow } from '@/components/TxnRow';
import { TxnEditor } from '@/components/TxnEditor';
import { useStore } from '@/store/store';
import { useUI } from '@/store/ui';
import { useCategories } from '@/store/selectors';
import { dayLabel, ymOf } from '@/lib/date';
import { formatWon, sumBy } from '@/lib/money';
import type { Txn } from '@/lib/types';
import { GROUP_LABEL } from '@/lib/defaults';

export default function TxnsPage() {
  const { month, setMonth } = useUI();
  const txns = useStore((s) => s.data.txns);
  const { list, byId } = useCategories();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [type, setType] = useState<'all' | 'expense' | 'income'>('all');
  const [allTime, setAllTime] = useState(false);
  const [limit, setLimit] = useState(200);
  const [edit, setEdit] = useState<Txn | null>(null);
  const dq = useDeferredValue(q.trim().toLowerCase());

  const filtered = useMemo(() => txns.filter((t) => {
    if (!allTime && ymOf(t.date) !== month) return false;
    const c = byId.get(t.categoryId);
    if (cat && t.categoryId !== cat) return false;
    if (type === 'income' && c?.group !== 'income') return false;
    if (type === 'expense' && c?.group === 'income') return false;
    if (dq && !(`${t.memo} ${c?.name ?? ''} ${t.amount}`.toLowerCase().includes(dq))) return false;
    return true;
  }).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt), [txns, month, allTime, cat, type, dq, byId]);

  const income = sumBy(filtered.filter((t) => byId.get(t.categoryId)?.group === 'income'), (t) => t.amount);
  const expense = sumBy(filtered.filter((t) => byId.get(t.categoryId)?.group !== 'income'), (t) => t.amount);

  const groups = useMemo(() => {
    const out: { date: string; items: Txn[] }[] = [];
    for (const t of filtered.slice(0, limit)) {
      const last = out[out.length - 1];
      if (last?.date === t.date) last.items.push(t);
      else out.push({ date: t.date, items: [t] });
    }
    return out;
  }, [filtered, limit]);

  return (
    <>
      <PageHeader title="거래 내역" subtitle={`${filtered.length.toLocaleString()}건 · 수입 ${formatWon(income)} · 지출 ${formatWon(expense)}`}
        right={<div className="flex items-center gap-2">
          {!allTime && <MonthPicker value={month} onChange={setMonth} />}
          <Button variant={allTime ? 'default' : 'outline'} size="sm" onClick={() => setAllTime(!allTime)}>전체 기간</Button>
        </div>} />
      <div className="mb-4 grid gap-2 sm:grid-cols-[1fr_180px_140px]">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="내용, 항목, 금액 검색" className="pl-9" />
        </div>
        <Select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="항목">
          <option value="">모든 항목</option>
          {(['income', 'fixed', 'variable'] as const).map((g) => (
            <optgroup key={g} label={GROUP_LABEL[g]}>
              {list.filter((c) => c.group === g).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </optgroup>
          ))}
        </Select>
        <Select value={type} onChange={(e) => setType(e.target.value as typeof type)} aria-label="구분">
          <option value="all">수입+지출</option><option value="expense">지출만</option><option value="income">수입만</option>
        </Select>
      </div>
      <Card className="px-2 py-2 sm:px-3">
        {groups.length === 0 && <p className="py-16 text-center text-sm text-muted-foreground">조건에 맞는 기록이 없어요</p>}
        {groups.map((g) => {
          const dayExp = sumBy(g.items.filter((t) => byId.get(t.categoryId)?.group !== 'income'), (t) => t.amount);
          return (
            <section key={g.date} className="border-b border-border/50 py-1 last:border-0">
              <div className="flex justify-between px-2 pt-2 text-xs font-bold text-muted-foreground">
                <span>{dayLabel(g.date)}{allTime ? ` · ${g.date.slice(0, 4)}` : ''}</span>
                {dayExp ? <span className="num">-{formatWon(dayExp)}</span> : null}
              </div>
              {g.items.map((t) => <TxnRow key={t.id} t={t} cat={byId.get(t.categoryId)} onClick={() => setEdit(t)} />)}
            </section>
          );
        })}
        {filtered.length > limit && <div className="p-3 text-center"><Button variant="outline" onClick={() => setLimit(limit + 300)}>더 보기 ({(filtered.length - limit).toLocaleString()}건)</Button></div>}
      </Card>
      <TxnEditor open={!!edit} onOpenChange={(o) => !o && setEdit(null)} txn={edit} />
    </>
  );
}
