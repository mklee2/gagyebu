import type { Category, CategoryGroup, MonthReview } from '@/lib/types';
import { Fragment } from 'react';
import type { YM } from '@/lib/date';
import { monthLabel } from '@/lib/date';
import { formatWon, sum } from '@/lib/money';
import { SHARE_WIDTH } from '@/lib/exportImage';
import { Cell, Pie, PieChart } from 'recharts';
import { uniqueColors, type DonutRow } from '@/components/CategoryDonut';
import { T } from './theme';
import type { Advice } from '@/lib/advice';

export interface ShareSection {
  key: CategoryGroup;
  title: string;
  income?: boolean;
  rows: { c: Category; budget: number; actual: number }[];
  b: number;
  a: number;
  note?: string;
  budgetNote?: string;
}

const hasReview = (r: MonthReview) =>
  !!r.summary || r.weeks.some((w) => w.noSpend != null || w.diff != null || w.dining != null)
  || !!r.best.title || r.best.amount != null || !!r.best.text || !!r.worst.title || r.worst.amount != null || !!r.worst.text;

const signed = (n: number) => `${n > 0 ? '+' : ''}${n.toLocaleString('ko-KR')}원`;

function ReviewHighlight({ label, color, h }: { label: string; color: string; h: MonthReview['best'] }) {
  return (
    <div style={{ flex: 1, minWidth: 0, background: T.panel, borderRadius: 14, padding: '14px 16px', borderLeft: `5px solid ${color}` }}>
      <div style={{ fontSize: 12, fontWeight: 800, color }}>{label}</div>
      <div style={{ fontSize: 16, fontWeight: 800, marginTop: 4, wordBreak: 'keep-all' }}>{h.title || '-'}</div>
      {h.amount != null && <div style={{ fontSize: 18, fontWeight: 800, color, marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>{formatWon(h.amount)}</div>}
      {h.text && <div style={{ fontSize: 13, lineHeight: 1.6, color: T.sub, marginTop: 6, whiteSpace: 'pre-wrap' }}>{h.text}</div>}
    </div>
  );
}

function ReviewBlock({ r }: { r: MonthReview }) {
  const weeks = r.weeks.filter((w) => w.noSpend != null || w.diff != null || w.dining != null);
  return (
    <div style={{ marginTop: 22 }}>
      <div style={{ fontSize: 20, fontWeight: 800, marginBottom: 12 }}>월말 회고</div>
      {r.summary && (
        <div style={{ background: T.panel, borderRadius: 14, padding: '16px 18px', marginBottom: 12 }}>
          <div style={{ fontSize: 14, fontWeight: 800, color: T.primary, marginBottom: 6 }}>총평</div>
          <div style={{ fontSize: 14, lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>{r.summary}</div>
        </div>
      )}
      {weeks.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 12 }}>
          {weeks.map((w) => (
            <div key={w.week} style={{ border: `1px solid ${T.line}`, borderRadius: 12, padding: '10px 12px' }}>
              <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 6 }}>{w.week}주차</div>
              {w.noSpend != null && <div style={{ fontSize: 13 }}>무지출 데이 <b>{w.noSpend}회</b></div>}
              {w.diff != null && <div style={{ fontSize: 13, color: w.diff < 0 ? T.expense : T.positive, fontWeight: 700 }}>주간 정산 차액 {signed(w.diff)}</div>}
              {w.dining != null && <div style={{ fontSize: 13 }}>외식·배달 <b>{w.dining}회</b></div>}
            </div>
          ))}
        </div>
      )}
      {(r.best.title || r.best.amount != null || r.best.text || r.worst.title || r.worst.amount != null || r.worst.text) && (
        <div style={{ display: 'flex', gap: 10 }}>
          {(r.best.title || r.best.amount != null || r.best.text) && <ReviewHighlight label="베스트 지출" color={T.positive} h={r.best} />}
          {(r.worst.title || r.worst.amount != null || r.worst.text) && <ReviewHighlight label="워스트 지출" color={T.expense} h={r.worst} />}
        </div>
      )}
    </div>
  );
}

export function MonthShareCard({ month, sections, donut, advice, review, mode = 'settle' }: { month: YM; sections: ShareSection[]; donut: DonutRow[]; advice?: Advice; review?: MonthReview; mode?: 'settle' | 'budget' }) {
  const budget = mode === 'budget';
  const incB = sum(sections.filter((s) => s.income).map((s) => s.b));
  const expA = sum(sections.filter((s) => !s.income).map((s) => s.a));
  const expB = sum(sections.filter((s) => !s.income).map((s) => s.b));
  const incA = sum(sections.filter((s) => s.income).map((s) => s.a));
  const balance = incA - expA;
  const expDiff = expA === 0 ? 0 : expB - expA; // 지출 기록이 없으면 오차 0
  const diffOf = (sec: ShareSection, b: number, a: number) => (a === 0 ? 0 : sec.income ? a - b : b - a); // 실제 0원이면 오차 0
  const diffText = (d: number) => (d === 0 ? '0' : `${d > 0 ? '+' : ''}${d.toLocaleString('ko-KR')}`);
  const diffColor = (d: number) => (d < 0 ? T.expense : d > 0 ? T.positive : T.sub);

  const donutBlock = !budget && donut.length > 0 ? (() => {
        const total = sum(donut.map((r) => r.value));
        const colors = uniqueColors(donut);
        return (
          <div style={{ background: T.panel, borderRadius: 12, padding: '16px 18px', marginBottom: 20 }}>
            <div style={{ fontSize: 15, fontWeight: 800, marginBottom: 10 }}>지출 항목 비율</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
              <div style={{ position: 'relative', width: 200, height: 200, flexShrink: 0 }}>
                <PieChart width={200} height={200}>
                  <Pie data={donut} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={62} outerRadius={98} paddingAngle={1} stroke="none" isAnimationActive={false}>
                    {donut.map((r, i) => <Cell key={r.id} fill={colors[i]} />)}
                  </Pie>
                </PieChart>
                <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                  <div style={{ fontSize: 11, color: T.sub }}>지출 총계</div>
                  <div style={{ fontSize: 14, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{formatWon(total)}</div>
                </div>
              </div>
              <ul style={{ flex: 1, minWidth: 0, listStyle: 'none', margin: 0, padding: 0 }}>
                {donut.slice(0, 10).map((r, i) => {
                  const pct = total ? Math.round((r.value / total) * 1000) / 10 : 0;
                  return (
                    <li key={r.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 13, padding: '3px 0' }}>
                      <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        <span style={{ color: colors[i] }}>●</span> {r.name}
                      </span>
                      <span style={{ fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>{pct}%</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        );
  })() : null;

  const summaryCells: ReadonlyArray<readonly [string, string, string, string]> = budget
    ? [
        ['수입 예산', formatWon(incB), T.positive, T.sub],
        ['지출 예산', formatWon(expB), T.expense, T.sub],
        ['예산 잔액 (수입-지출)', formatWon(incB - expB), incB - expB >= 0 ? T.income : T.expense, T.sub],
      ]
    : [
        ['수입', formatWon(incA), T.positive, T.sub],
        ['지출', formatWon(expA), T.expense, T.sub],
        ['잔액 (수입-지출)', formatWon(balance), balance >= 0 ? T.income : T.expense, T.sub],
        [expDiff >= 0 ? '지출 예산 남음' : '지출 예산 초과', formatWon(Math.abs(expDiff)), expDiff >= 0 ? T.positive : T.expense, T.sub],
      ];

  return (
    <div style={{ width: SHARE_WIDTH, background: T.bg, color: T.text, fontFamily: T.font, padding: 28, boxSizing: 'border-box' }}>
      <div style={{ borderBottom: `3px solid ${T.primary}`, paddingBottom: 12, marginBottom: 18 }}>
        <div style={{ fontSize: 26, fontWeight: 800 }}>{monthLabel(month)} 월말 정산</div>
        <div style={{ fontSize: 14, color: T.sub, marginTop: 4 }}>{budget ? '예산 계획' : '예산과 실제 지출 비교'}</div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 20 }}>
        {summaryCells.map(([label, value, color, labelColor]) => (
          <div key={label} data-mask={`월말 요약 · ${label}`} style={{ background: T.panel, borderRadius: 12, padding: '12px 14px' }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: labelColor }}>{label}</div>
            <div style={{ fontSize: 18, fontWeight: 800, color, marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
          </div>
        ))}
      </div>

      {sections.map((sec) => {
        const d = diffOf(sec, sec.b, sec.a);
        return (
          <Fragment key={sec.key}>
            {sec.key === 'fixed' && donutBlock}
          <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: sec.note || sec.budgetNote ? 6 : 16, fontSize: 14, fontVariantNumeric: 'tabular-nums' }}>
            <thead>
              <tr style={{ background: T.panel, color: T.sub, fontSize: 12 }}>
                <th style={{ textAlign: 'left', padding: '9px 10px', fontSize: 14, color: T.text }}>{sec.title}</th>
                <th style={{ textAlign: 'right', padding: '9px 10px', width: '24%' }}>예산</th>
                {!budget && <th style={{ textAlign: 'right', padding: '9px 10px', width: '24%' }}>{sec.income ? '수입' : '지출'}</th>}
                {!budget && <th style={{ textAlign: 'right', padding: '9px 10px', width: '20%' }}>오차</th>}
              </tr>
            </thead>
            <tbody>
              {sec.rows.map(({ c, budget, actual }) => {
                const rd = diffOf(sec, budget, actual);
                return (
                  <tr key={c.id} data-mask={`${sec.title} · ${c.name}`} style={{ borderBottom: `1px solid ${T.line}` }}>
                    <td style={{ padding: '7px 10px' }}>
                      <span style={{ color: c.color }}>●</span> {c.name}
                    </td>
                    <td style={{ textAlign: 'right', padding: '7px 10px', color: T.sub }}>{budget.toLocaleString('ko-KR')}</td>
                    {!budget && <td style={{ textAlign: 'right', padding: '7px 10px', fontWeight: 700 }}>{actual.toLocaleString('ko-KR')}</td>}
                    {!budget && <td style={{ textAlign: 'right', padding: '7px 10px', color: diffColor(rd) }}>{diffText(rd)}</td>}
                  </tr>
                );
              })}
              <tr data-mask={`${sec.title} 총계`} style={{ background: T.panel, fontWeight: 800 }}>
                <td style={{ padding: '9px 10px' }}>{sec.title} 총계</td>
                <td style={{ textAlign: 'right', padding: '9px 10px' }}>{sec.b.toLocaleString('ko-KR')}</td>
                {!budget && <td style={{ textAlign: 'right', padding: '9px 10px' }}>{sec.a.toLocaleString('ko-KR')}</td>}
                {!budget && <td style={{ textAlign: 'right', padding: '9px 10px', color: diffColor(d) }}>{diffText(d)}</td>}
              </tr>
            </tbody>
          </table>
          {sec.budgetNote && (
            <div style={{ background: T.panel, borderRadius: 10, padding: '10px 12px', marginBottom: 8, fontSize: 13, lineHeight: 1.6 }}>
              <div style={{ fontWeight: 800, marginBottom: 4 }}>{sec.title} 예산 피드백</div>
              <div style={{ whiteSpace: 'pre-wrap' }}>{sec.budgetNote}</div>
            </div>
          )}
          {!budget && sec.note && (
            <div style={{ background: T.panel, borderRadius: 10, padding: '10px 12px', marginBottom: 16, fontSize: 13, lineHeight: 1.6 }}>
              <div style={{ fontWeight: 800, marginBottom: 4 }}>{sec.title} 정산 피드백</div>
              <div style={{ whiteSpace: 'pre-wrap' }}>{sec.note}</div>
            </div>
          )}
          </Fragment>
        );
      })}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: T.text, color: '#fff', borderRadius: 12, padding: '14px 18px' }}>
        <span style={{ fontSize: 15, fontWeight: 700 }}>{budget ? '지출 예산 합계' : `지출 총계 (예산 ${formatWon(expB)})`}</span>
        <span data-mask={budget ? '지출 예산 합계' : '지출 총계'} style={{ fontSize: 20, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{formatWon(budget ? expB : expA)}</span>
      </div>

      {!budget && review && hasReview(review) && <ReviewBlock r={review} />}

      {!budget && advice && !advice.empty && (
        <div style={{ background: T.panel, borderRadius: 12, padding: '16px 18px', marginBottom: 20 }}>
          <div style={{ fontSize: 15, fontWeight: 800, marginBottom: 10 }}>AI 조언</div>
          {[
            { title: '잘한 점', items: advice.good, color: T.income },
            { title: '개선할 점', items: advice.improve, color: T.expense },
            { title: '다음 달에 해볼 것', items: advice.next, color: T.primary },
          ].map((g) => (
            <div key={g.title} style={{ marginBottom: 10 }}>
              <div style={{ fontSize: 13, fontWeight: 800, color: g.color, marginBottom: 4 }}>{g.title}</div>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.6 }}>
                {g.items.map((t) => <li key={t}>{t}</li>)}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
