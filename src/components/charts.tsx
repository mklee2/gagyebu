import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatCompact, formatWon } from '@/lib/money';

/** 검증된 범주형 팔레트(라이트/다크) - CSS 변수로 전환 */
export const SERIES = { income: 'var(--series-1)', expense: 'var(--series-2)' };

function TipBox({ active, payload, label }: { active?: boolean; payload?: { name: string; value: number; color: string }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-border bg-card px-3 py-2 text-xs shadow-lg">
      <p className="mb-1 font-bold">{label}</p>
      {payload.map((p) => (
        <p key={p.name} className="flex items-center gap-2">
          <span className="size-2.5 rounded-sm" style={{ background: p.color }} />
          <span className="text-muted-foreground">{p.name}</span>
          <span className="ml-auto pl-3 font-semibold num">{formatWon(p.value)}</span>
        </p>
      ))}
    </div>
  );
}

export function IncomeExpenseChart({ data, height = 240 }: { data: { label: string; 수입: number; 지출: number }[]; height?: number }) {
  return (
    <div>
      <div className="mb-2 flex gap-4 text-xs font-semibold text-muted-foreground">
        <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: SERIES.income }} />수입</span>
        <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: SERIES.expense }} />지출</span>
      </div>
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={data} barGap={2} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} />
          <YAxis width={44} tickLine={false} axisLine={false} tickFormatter={(v) => formatCompact(v)} tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} />
          <Tooltip content={<TipBox />} cursor={{ fill: 'hsl(var(--muted))', opacity: 0.6 }} />
          <Bar dataKey="수입" fill={SERIES.income} radius={[4, 4, 0, 0]} maxBarSize={22} />
          <Bar dataKey="지출" fill={SERIES.expense} radius={[4, 4, 0, 0]} maxBarSize={22} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** 카테고리 순위: 단일 계열 가로 막대 (HTML) */
export function RankBars({ rows, total }: { rows: { id: string; name: string; value: number }[]; total: number }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => (
        <li key={r.id} className="group" title={`${r.name} ${formatWon(r.value)}`}>
          <div className="mb-1 flex items-baseline justify-between text-sm">
            <span className="font-semibold">{r.name}</span>
            <span className="num font-semibold">
              {formatWon(r.value)} <span className="ml-1 text-xs font-medium text-muted-foreground">{total ? Math.round((r.value / total) * 1000) / 10 : 0}%</span>
            </span>
          </div>
          <div className="h-2 rounded-full bg-muted">
            <div className="h-2 rounded-full transition-[width] duration-500 group-hover:opacity-80" style={{ width: `${(r.value / max) * 100}%`, background: SERIES.income }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
