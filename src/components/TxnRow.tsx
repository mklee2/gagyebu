import { memo } from 'react';
import type { Category, Txn } from '@/lib/types';
import { formatWon } from '@/lib/money';
import { dayLabel } from '@/lib/date';
import { cn } from '@/lib/utils';

export const TxnRow = memo(function TxnRow({ t, cat, onClick, showDate }: { t: Txn; cat?: Category; onClick?: () => void; showDate?: boolean }) {
  const income = cat?.group === 'income';
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left transition-colors hover:bg-muted/70">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl text-[13px] font-bold text-white" style={{ background: cat?.color ?? '#94a3b8' }}>
        {(cat?.name ?? '?').slice(0, 1)}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{t.memo || cat?.name || '미분류'}</span>
        <span className="block truncate text-xs text-muted-foreground">{cat?.name ?? '미분류'}{showDate ? ` · ${dayLabel(t.date)}` : ''}</span>
      </span>
      <span className={cn('num shrink-0 text-[15px] font-bold', income ? 'text-income' : 'text-foreground')}>{income ? '+' : '-'}{formatWon(t.amount)}</span>
    </button>
  );
});
