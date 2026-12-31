import type { YearMonthRow } from '@/lib/advice';
import { formatWon } from '@/lib/money';
import { SHARE_WIDTH } from '@/lib/exportImage';
import { Bar, BarChart, CartesianGrid, Legend, XAxis, YAxis } from 'recharts';
import { T } from './theme';

/** 차트 축에 쓰는 짧은 금액 (예: 150만) */
const compact = (v: number) => (Math.abs(v) >= 10000 ? `${Math.round(v / 10000).toLocaleString('ko-KR')}만` : v.toLocaleString('ko-KR'));

interface Props {
  year: number;
  months: YearMonthRow[];
  totalInc: number;
  totalExp: number;
  ranking: { name: string; value: number }[];
  feedback: string;
  advice: string;
  /** 화면이 표 모드면 true: 월별 표, 아니면 월별 차트 */
  table?: boolean;
}

/** 통계 화면을 한 장으로 옮긴 이미지: 요약, 월별 표, 항목별 지출, 피드백, AI 조언 */
export function YearStatsShareCard({ year, months, totalInc, totalExp, ranking, feedback, advice, table = false }: Props) {
  const maxRank = ranking.length ? ranking[0].value : 0;
  const saved = totalInc - totalExp;
  const activeMonths = months.filter((m) => m.expense > 0).length;
  const tiles = [
    ['연간 수입', formatWon(totalInc), T.positive],
    ['연간 지출', formatWon(totalExp), T.expense],
    ['연간 저축(수입-지출)', formatWon(saved), saved >= 0 ? T.income : T.expense],
    ['월평균 지출', formatWon(activeMonths ? Math.round(totalExp / activeMonths) : 0), T.text],
  ] as const;
  const box = { background: T.panel, borderRadius: 12, padding: '12px 14px', marginBottom: 14, fontSize: 13, lineHeight: 1.6 };
  return (
    <div style={{ width: SHARE_WIDTH, background: T.bg, color: T.text, fontFamily: T.font, padding: 28, boxSizing: 'border-box' }}>
      <div style={{ borderBottom: `3px solid ${T.primary}`, paddingBottom: 12, marginBottom: 18 }}>
        <div style={{ fontSize: 26, fontWeight: 800 }}>{year}년 통계</div>
        <div style={{ fontSize: 14, color: T.sub, marginTop: 4 }}>한 해의 흐름 · 피드백과 AI 조언</div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 20 }}>
        {tiles.map(([label, value, color]) => (
          <div key={label} data-mask={`연간 요약 · ${label}`} style={{ background: T.panel, borderRadius: 12, padding: '12px 14px' }}>
            <div style={{ fontSize: 12, color: T.sub }}>{label}</div>
            <div style={{ fontSize: 18, fontWeight: 800, color, marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
          </div>
        ))}
      </div>

      {!table && (
        <div style={{ background: T.panel, borderRadius: 12, padding: '12px 8px 6px', marginBottom: 20 }}>
          <div style={{ fontSize: 15, fontWeight: 800, marginLeft: 8, marginBottom: 6 }}>월별 수입·지출</div>
          <BarChart width={640} height={260} data={months} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={T.line} />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: T.sub }} />
            <YAxis width={48} tickLine={false} axisLine={false} tickFormatter={compact} tick={{ fontSize: 11, fill: T.sub }} />
            <Legend verticalAlign="top" height={28} iconType="circle" wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="income" name="수입" fill={T.positive} radius={[4, 4, 0, 0]} isAnimationActive={false} />
            <Bar dataKey="expense" name="지출" fill={T.expense} radius={[4, 4, 0, 0]} isAnimationActive={false} />
          </BarChart>
        </div>
      )}
      {table && (
      <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 20, fontSize: 13, fontVariantNumeric: 'tabular-nums' }}>
        <thead>
          <tr style={{ background: T.panel, color: T.sub, fontSize: 12 }}>
            <th style={{ textAlign: 'left', padding: '8px 10px' }}>월</th>
            <th style={{ textAlign: 'right', padding: '8px 10px' }}>수입</th>
            <th style={{ textAlign: 'right', padding: '8px 10px' }}>지출</th>
            <th style={{ textAlign: 'right', padding: '8px 10px' }}>잔액</th>
          </tr>
        </thead>
        <tbody>
          {months.map((m) => (
            <tr key={m.label} data-mask={`월별 · ${m.label}`} style={{ borderBottom: `1px solid ${T.line}` }}>
              <td style={{ padding: '6px 10px', fontWeight: 700 }}>{m.label}</td>
              <td style={{ textAlign: 'right', padding: '6px 10px' }}>{m.income.toLocaleString('ko-KR')}</td>
              <td style={{ textAlign: 'right', padding: '6px 10px' }}>{m.expense.toLocaleString('ko-KR')}</td>
              <td style={{ textAlign: 'right', padding: '6px 10px', color: m.income - m.expense < 0 ? T.expense : T.income }}>{(m.income - m.expense).toLocaleString('ko-KR')}</td>
            </tr>
          ))}
        </tbody>
      </table>
      )}

      {ranking.length > 0 && (
        <div style={{ marginBottom: 20 }}>
          <div style={{ fontSize: 15, fontWeight: 800, marginBottom: 8 }}>항목별 연간 지출</div>
          {ranking.slice(0, 12).map((r) => (
            <div key={r.name} data-mask={`항목별 지출 · ${r.name}`} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '4px 0', fontSize: 13, borderBottom: `1px solid ${T.line}` }}>
              <span style={{ width: 110, flexShrink: 0, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>{r.name}</span>
              <span style={{ flex: 1, height: 10, background: T.line, borderRadius: 5, overflow: 'hidden' }}>
                <span style={{ display: 'block', height: '100%', width: `${maxRank ? (r.value / maxRank) * 100 : 0}%`, background: T.primary, borderRadius: 5 }} />
              </span>
              <span style={{ width: 150, flexShrink: 0, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                {formatWon(r.value)} · {totalExp ? Math.round((r.value / totalExp) * 1000) / 10 : 0}%
              </span>
            </div>
          ))}
        </div>
      )}

      {feedback.trim() && (
        <div style={box}>
          <div style={{ fontWeight: 800, marginBottom: 4 }}>내 피드백</div>
          <div style={{ whiteSpace: 'pre-wrap' }}>{feedback}</div>
        </div>
      )}
      {advice.trim() && (
        <div data-mask="연간 조언" style={box}>
          <div style={{ fontWeight: 800, marginBottom: 4 }}>AI 조언</div>
          <div style={{ whiteSpace: 'pre-wrap' }}>{advice}</div>
        </div>
      )}
    </div>
  );
}
