import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { formatWon } from '@/lib/money';

export interface DonutRow {
  id: string;
  name: string;
  color: string;
  value: number;
}

/** 같은 색이 두 항목에 겹치면 겹치지 않는 보조 색을 쓴다 (항목 색은 그대로 두고 도넛에서만 구분) */
const FALLBACK = ['#0ea5e9', '#f43f5e', '#22c55e', '#a855f7', '#f59e0b', '#14b8a6', '#6366f1', '#84cc16'];
export function uniqueColors(rows: DonutRow[]): string[] {
  const used = new Set<string>();
  let fb = 0;
  return rows.map((r) => {
    if (!used.has(r.color)) {
      used.add(r.color);
      return r.color;
    }
    // 보조 색을 한 바퀴만 찾는다 (모두 쓰였으면 항목 색을 그대로 둔다)
    let c = r.color;
    for (let k = 0; k < FALLBACK.length; k++) {
      const cand = FALLBACK[(fb + k) % FALLBACK.length];
      if (!used.has(cand)) {
        c = cand;
        fb = fb + k + 1;
        break;
      }
    }
    used.add(c);
    return c;
  });
}

/** 지출 항목 비율 도넛. rows는 금액 내림차순, 0원 제외로 호출측에서 준비 */
export function CategoryDonut({ rows, total }: { rows: DonutRow[]; total: number }) {
  if (rows.length === 0) {
    return <p className="py-10 text-center text-sm text-muted-foreground">지출 기록이 없어요</p>;
  }
  const colors = uniqueColors(rows);
  return (
    <div>
      <div className="relative mx-auto h-56 w-56">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={rows} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="100%" paddingAngle={1} stroke="none" isAnimationActive={false}>
              {rows.map((r, i) => <Cell key={r.id} fill={colors[i]} />)}
            </Pie>
            <Tooltip formatter={(v) => formatWon(Number(v))} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div>
            <p className="text-xs text-muted-foreground">지출 총계</p>
            <p className="num text-base font-extrabold">{formatWon(total)}</p>
          </div>
        </div>
      </div>
      <ul className="mt-5 space-y-2.5">
        {rows.map((r, i) => {
          const pct = total ? Math.round((r.value / total) * 1000) / 10 : 0;
          return (
            <li key={r.id}>
              <div className="mb-1 flex items-baseline justify-between text-sm">
                <span className="flex items-center gap-2 font-semibold"><span className="size-2.5 rounded-full" style={{ background: colors[i] }} />{r.name}</span>
                <span className="num text-sm font-semibold">{formatWon(r.value)} <span className="ml-1 text-xs font-medium text-muted-foreground">{pct}%</span></span>
              </div>
              <div className="h-1.5 rounded-full bg-muted">
                <div className="h-1.5 rounded-full" style={{ width: `${pct}%`, background: colors[i] }} />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
