import React from 'react';
import type { MoneyPlan } from '@/lib/types';
import { formatWon } from '@/lib/money';
import { grandTotal, MONEY_ROWS, monthTotal, rowTotal } from '@/lib/moneyPlan';
import { SHARE_WIDTH } from '@/lib/exportImage';
import { T } from './theme';

const cell: React.CSSProperties = { padding: '5px 6px', borderBottom: `1px solid ${T.line}`, verticalAlign: 'top', fontSize: 11 };
const head: React.CSSProperties = { ...cell, fontWeight: 800, background: T.panel };
const fmt = (v: number | null) => (v == null || v === 0 ? '' : v.toLocaleString('ko-KR'));

/** 엑셀과 같이 12개월을 2개월씩 6개 블록으로 나눠 그린다 */
export function MoneyPlanShareCard({ p }: { p: MoneyPlan }) {
  const blocks = [0, 2, 4, 6, 8, 10].map((start) => [start, start + 1]);
  return (
    <div style={{ width: SHARE_WIDTH, background: T.bg, color: T.text, fontFamily: T.font, padding: 28, boxSizing: 'border-box' }}>
      <div style={{ borderBottom: `3px solid ${T.primary}`, paddingBottom: 12, marginBottom: 18 }}>
        <div style={{ fontSize: 26, fontWeight: 800 }}>{p.year}년 머니플랜</div>
        <div data-mask="머니플랜 · 특별비 총 합계" style={{ fontSize: 14, color: T.sub, marginTop: 4 }}>특별비 총 합계 {formatWon(grandTotal(p))}</div>
      </div>
      {blocks.map(([a, b]) => (
        <table key={a} style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 12 }}>
          <tbody>
            <tr>
              <td style={{ ...head, width: 120 }}>{p.year}년</td>
              {[a, b].map((m) => <td key={m} colSpan={2} style={{ ...head, textAlign: 'center' }}>{m + 1}월</td>)}
            </tr>
            {MONEY_ROWS.map((r) => (
              <tr data-mask={`머니플랜 · ${r.label}`} key={r.key}>
                <td style={{ ...cell, fontWeight: 700, color: T.sub }}>{r.label}</td>
                {[a, b].map((m) => (
                  <React.Fragment key={m}>
                    <td key={`${m}t`} style={{ ...cell, whiteSpace: 'pre-wrap' }}>{p.rows[r.key][m].text}</td>
                    <td key={`${m}a`} style={{ ...cell, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{fmt(p.rows[r.key][m].amount)}</td>
                  </React.Fragment>
                ))}
              </tr>
            ))}
            <tr data-mask="머니플랜 · 월별 총">
              <td style={{ ...cell, fontWeight: 800 }}>총</td>
              {[a, b].map((m) => <td key={m} colSpan={2} style={{ ...cell, textAlign: 'right', fontWeight: 800 }}>{fmt(monthTotal(p, m))}</td>)}
            </tr>
          </tbody>
        </table>
      ))}
      <div style={{ background: T.panel, borderRadius: 12, padding: '10px 14px', fontSize: 13 }}>
        <div style={{ fontWeight: 800, marginBottom: 6 }}>행별 합계</div>
        {MONEY_ROWS.map((r) => (
          <div key={r.key} data-mask={`머니플랜 · ${r.label}`} style={{ display: 'flex', justifyContent: 'space-between', padding: '2px 0' }}>
            <span>{r.label}</span><span style={{ fontVariantNumeric: 'tabular-nums' }}>{formatWon(rowTotal(p, r.key))}</span>
          </div>
        ))}
      </div>
      {p.feedback.trim() && (
        <div style={{ background: T.panel, borderRadius: 12, padding: '12px 14px', marginTop: 16 }}>
          <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 6 }}>피드백</div>
          <div style={{ fontSize: 14, lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>{p.feedback}</div>
        </div>
      )}
    </div>
  );
}
