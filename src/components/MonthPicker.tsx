import { ChevronLeft, ChevronRight } from 'lucide-react';
import { addMonths, monthLabel, type YM } from '@/lib/date';
import { Button } from './ui/button';

export function MonthPicker({ value, onChange, label }: { value: YM; onChange: (v: YM) => void; label?: string }) {
  return (
    <div className="flex items-center gap-1 rounded-xl border border-border/60 bg-card p-1 shadow-sm">
      <Button variant="ghost" size="iconSm" aria-label="이전" onClick={() => onChange(addMonths(value, -1))}><ChevronLeft /></Button>
      <span className="min-w-[7.5rem] text-center text-sm font-bold num">{label ?? monthLabel(value)}</span>
      <Button variant="ghost" size="iconSm" aria-label="다음" onClick={() => onChange(addMonths(value, 1))}><ChevronRight /></Button>
    </div>
  );
}
