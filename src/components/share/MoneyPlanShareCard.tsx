import type { MoneyPlan } from '@/lib/types';
import { formatWon } from '@/lib/money';
import { grandTotal, MONEY_ROWS, monthTotal, rowTotal } from '@/lib/moneyPlan';
import { SHARE_WIDTH } from '@/lib/exportImage';
import { T } from './theme';

/** 금액은 있을 때만 「1,000원」으로, 없으면 「–」 */
const won = (v: number | null | undefined) => (v ? `${v.toLocaleString('ko-KR')}원` : '–');

/** 12개월을 월별 카드 2열로 나눠 그린다. 글자를 키우고 항목마다 줄을 나눠 읽기 쉽게 */
export function MoneyPlanShareCard({ p }: { p: MoneyPlan }) {
  const months = Array.from({ length: 12 }, (_, i) => i);
  return (
    <div style={{ width: SHARE_WIDTH, background: T.bg, color: T.text, fontFamily: T.font, padding: 28, boxSizing: 'border-box' }}>
      <div style={{ borderBottom: `3px solid ${T.primary}`, paddingBottom: 12, marginBottom: 18 }}>
        <div style={{ fontSize: 26, fontWeight: 800 }}>{p.year}년 머니플랜</div>
        <div data-mask="머니플랜 · 특별비 총 합계" style={{ fontSize: 15, color: T.sub, marginTop: 4 }}>특별비 총 합계 {formatWon(grandTotal(p))}</div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 16 }}>
        {months.map((m) => (
          <div key={m} style={{ background: T.panel, borderRadius: 12, padding: '12px 14px', boxSizing: 'border-box', minWidth: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', borderBottom: `2px solid ${T.line}`, paddingBottom: 6, marginBottom: 4 }}>
              <span style={{ fontSize: 17, fontWeight: 800 }}>{m + 1}월</span>
              <span data-mask="머니플랜 · 월별 총" style={{ fontSize: 15, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{won(monthTotal(p, m))}</span>
            </div>
            {MONEY_ROWS.map((r) => {
              const c = p.rows[r.key][m];
              return (
                <div key={r.key} data-mask={`머니플랜 · ${r.label}`} style={{ padding: '6px 0', borderBottom: `1px solid ${T.line}` }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'baseline' }}>
                    <span style={{ fontSize: 12, fontWeight: 700, color: T.sub }}>{r.label}</span>
                    <span style={{ fontSize: 14, fontWeight: 800, fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>{won(c.amount)}</span>
                  </div>
                  {c.text.trim() && (
                    <div style={{ fontSize: 13, lineHeight: 1.5, marginTop: 2, whiteSpace: 'pre-wrap', wordBreak: 'keep-all' }}>{c.text}</div>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      <div style={{ background: T.panel, borderRadius: 12, padding: '12px 14px' }}>
        <div style={{ fontSize: 15, fontWeight: 800, marginBottom: 8 }}>항목별 합계</div>
        {MONEY_ROWS.map((r) => (
          <div key={r.key} data-mask={`머니플랜 · ${r.label}`} style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', fontSize: 14 }}>
            <span>{r.label}</span>
            <span style={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{formatWon(rowTotal(p, r.key))}</span>
          </div>
        ))}
      </div>

      {p.feedback.trim() && (
        <div style={{ background: T.panel, borderRadius: 12, padding: '12px 14px', marginTop: 16 }}>
          <div style={{ fontSize: 15, fontWeight: 800, marginBottom: 6 }}>피드백</div>
          <div style={{ fontSize: 14, lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>{p.feedback}</div>
        </div>
      )}
    </div>
  );
}
