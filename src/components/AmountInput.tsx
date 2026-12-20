import { useEffect, useState } from 'react';
import { formatWon, safeParseWon } from '@/lib/money';
import { cn } from '@/lib/utils';

/** 금액 입력: 숫자/콤마/한글 단위 허용, 정수 원으로만 확정 */
export function AmountInput({ value, onChange, autoFocus, className, quick = true, placeholder = '0' }: {
  value: number | null; onChange: (v: number | null) => void; autoFocus?: boolean; className?: string; quick?: boolean; placeholder?: string;
}) {
  const [text, setText] = useState(value ? value.toLocaleString('ko-KR') : '');
  useEffect(() => {
    const parsed = safeParseWon(text);
    if (parsed !== value) setText(value ? value.toLocaleString('ko-KR') : '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  const parsed = safeParseWon(text);
  const invalid = text.trim() !== '' && parsed == null;
  const onText = (t: string) => {
    // 순수 숫자는 입력 중에도 콤마 표시
    const digits = t.replace(/[,\s]/g, '');
    const display = /^\d+$/.test(digits) ? Number(digits).toLocaleString('ko-KR') : t;
    setText(display);
    onChange(safeParseWon(display));
  };
  const add = (n: number) => onChange((value ?? 0) + n);
  return (
    <div className={className}>
      <div className={cn('flex items-baseline gap-1 rounded-2xl border-2 bg-card px-4 py-3 transition-colors focus-within:border-primary', invalid ? 'border-destructive' : 'border-input')}>
        <input
          inputMode="numeric" autoFocus={autoFocus} value={text} placeholder={placeholder}
          onChange={(e) => onText(e.target.value)}
          className="num w-full min-w-0 bg-transparent text-right text-3xl font-extrabold tracking-tight outline-none placeholder:text-muted-foreground/40"
        />
        <span className="text-lg font-bold text-muted-foreground">원</span>
      </div>
      <div className="mt-1.5 flex min-h-5 items-center justify-between text-xs">
        <span className={invalid ? 'text-destructive' : 'text-muted-foreground'}>
          {invalid ? '금액을 확인해 주세요 (예: 12000, 1.2만)' : parsed != null && /[만천억백]/.test(text) ? `= ${formatWon(parsed)}` : ''}
        </span>
      </div>
      {quick ? (
        <div className="mt-1 flex gap-1.5 overflow-x-auto scrollbar-none">
          {[1000, 5000, 10000, 50000, 100000].map((n) => (
            <button key={n} type="button" onClick={() => add(n)} className="shrink-0 rounded-lg bg-muted px-2.5 py-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground">
              +{n >= 10000 ? `${n / 10000}만` : `${n / 1000}천`}
            </button>
          ))}
          <button type="button" onClick={() => onChange(null)} className="shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground">지우기</button>
        </div>
      ) : null}
    </div>
  );
}
