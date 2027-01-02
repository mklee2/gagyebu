import type { Category, DayEvent, Highlight, Meal, Plan, Txn, WeekHighlight } from '@/lib/types';
import type { ISODate } from '@/lib/date';
import { DOW, fromISO, today, weekLabel } from '@/lib/date';
import { formatWon, sumBy } from '@/lib/money';
import { SHARE_WIDTH } from '@/lib/exportImage';
import { T } from './theme';

export function WeekShareCard({ week, days, txByDate, byId, meals, events, plans, highlight }: {
  week: ISODate;
  days: ISODate[];
  txByDate: Map<ISODate, Txn[]>;
  byId: Map<string, Category>;
  meals: Meal[];
  events: DayEvent[];
  plans: Plan[];
  highlight?: WeekHighlight;
}) {
  const isExp = (t: Txn) => byId.get(t.categoryId)?.group !== 'income';
  const expOf = (d: ISODate) => (txByDate.get(d) ?? []).filter(isExp);
  const spent = sumBy(days.flatMap(expOf), (t) => t.amount);
  const planTotal = sumBy(plans, (p) => p.amount);
  const remain = planTotal - spent;
  const mealOf = (d: ISODate, slot: 'lunch' | 'dinner') => meals.find((m) => m.date === d && m.slot === slot)?.text;
  const eventOf = (d: ISODate) => events.find((e) => e.date === d)?.text;
  const s0 = fromISO(days[0]), s6 = fromISO(days[6]);
  const range = `${s0.getMonth() + 1}.${s0.getDate()} ~ ${s6.getMonth() + 1}.${s6.getDate()}`;

  return (
    <div style={{ width: SHARE_WIDTH, background: T.bg, color: T.text, fontFamily: T.font, padding: 28, boxSizing: 'border-box' }}>
      <div style={{ borderBottom: `3px solid ${T.primary}`, paddingBottom: 12, marginBottom: 18 }}>
        <div style={{ fontSize: 26, fontWeight: 800 }}>{weekLabel(week)} 정산</div>
        <div style={{ fontSize: 14, color: T.sub, marginTop: 4 }}>{range} · 식단과 지출</div>
      </div>

      <div style={{ display: 'flex', gap: 10, marginBottom: 20 }}>
        {[
          ['계획(예산)', formatWon(planTotal), T.text],
          ['실제 지출', formatWon(spent), T.expense],
          [remain >= 0 ? '남은 예산' : '예산 초과', formatWon(Math.abs(remain)), remain >= 0 ? T.income : T.expense],
        ].map(([label, value, color]) => (
          <div key={label} data-mask={`주간 · ${label}`} style={{ flex: 1, background: T.panel, borderRadius: 12, padding: '12px 14px' }}>
            <div style={{ fontSize: 12, color: T.sub }}>{label}</div>
            <div style={{ fontSize: 17, fontWeight: 800, color: color as string, marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
          </div>
        ))}
      </div>

      {days.map((d, i) => {
        const exps = expOf(d);
        const total = sumBy(exps, (t) => t.amount);
        const dayPlans = plans.filter((p) => p.date === d);
        const dayPlan = sumBy(dayPlans, (p) => p.amount);
        const lunch = mealOf(d, 'lunch');
        const dinner = mealOf(d, 'dinner');
        const ev = eventOf(d);
        const dt = fromISO(d);
        const md = `${dt.getMonth() + 1}/${dt.getDate()}`;
        // 아직 지나지 않은 날에 예산이 잡혀 있으면 무지출이 아니라 예산 금액을 보여 준다
        const showPlan = !total && dayPlan > 0 && d >= today();
        const dowColor = i === 0 ? '#e11d48' : i === 6 ? '#0284c7' : T.text;
        return (
          <div key={d} style={{ border: `1px solid ${T.line}`, borderRadius: 12, marginBottom: 10, overflow: 'hidden' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: T.panel, padding: '9px 14px' }}>
              <div style={{ fontSize: 16, fontWeight: 800 }}>
                {md} <span style={{ color: dowColor }}>({DOW[dt.getDay()]})</span>
              </div>
              <div data-mask={`${md} ${showPlan ? '예산' : '지출'}`} style={{ fontSize: 14, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                {showPlan ? `예산 ${formatWon(dayPlan)}` : total ? `지출 ${formatWon(total)}` : '무지출'}
              </div>
            </div>
            <div style={{ padding: '10px 14px', fontSize: 14, lineHeight: 1.6 }}>
              <div style={{ display: 'flex', gap: 8 }}><span style={{ width: 34, color: T.sub, flexShrink: 0 }}>점심</span><span style={{ whiteSpace: 'pre-line' }}>{lunch || '—'}</span></div>
              <div style={{ display: 'flex', gap: 8 }}><span style={{ width: 34, color: T.sub, flexShrink: 0 }}>저녁</span><span style={{ whiteSpace: 'pre-line' }}>{dinner || '—'}</span></div>
              {ev ? <div style={{ display: 'flex', gap: 8 }}><span style={{ width: 34, color: T.primary, flexShrink: 0 }}>일정</span><span style={{ whiteSpace: 'pre-line' }}>{ev}</span></div> : null}
              {dayPlans.length > 0 && (
                <div style={{ marginTop: 8, borderTop: `1px dashed ${T.line}`, paddingTop: 6 }}>
                  <SectionHead label="예산" total={dayPlan} mask={`${md} 예산`} />
                  {dayPlans.map((p) => (
                    <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '2px 0' }}>
                      <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.memo || '계획'}</span>
                      <span data-mask={`${md} 예산`} style={{ fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>{p.amount ? formatWon(p.amount) : ''}</span>
                    </div>
                  ))}
                </div>
              )}
              {exps.length > 0 && (
                <div style={{ marginTop: 8, borderTop: `1px dashed ${T.line}`, paddingTop: 6 }}>
                  {dayPlans.length > 0 && <SectionHead label="지출" total={total} mask={`${md} 지출`} />}
                  {exps.map((t) => {
                    const c = byId.get(t.categoryId);
                    return (
                      <div key={t.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '2px 0' }}>
                        <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          <span style={{ color: c?.color ?? T.sub }}>●</span> {t.memo || c?.name || '지출'}
                          {t.memo && c ? <span style={{ color: T.sub, fontSize: 12 }}> · {c.name}</span> : null}
                        </span>
                        <span data-mask={`${md} 지출`} style={{ fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>{formatWon(t.amount)}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        );
      })}

      {highlight && (hasHighlight(highlight.best) || hasHighlight(highlight.worst)) && (
        <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
          {hasHighlight(highlight.best) && <HighlightBox label="베스트 지출" color={T.positive} h={highlight.best} />}
          {hasHighlight(highlight.worst) && <HighlightBox label="워스트 지출" color={T.expense} h={highlight.worst} />}
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: T.text, color: '#fff', borderRadius: 12, padding: '14px 18px', marginTop: 8 }}>
        <span style={{ fontSize: 15, fontWeight: 700 }}>이번 주 지출 합계</span>
        <span data-mask="주간 총 지출" style={{ fontSize: 20, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{formatWon(spent)}</span>
      </div>
    </div>
  );
}

function SectionHead({ label, total, mask }: { label: string; total: number; mask: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 700, color: T.sub }}>
      <span>{label}</span>
      <span data-mask={mask} style={{ fontVariantNumeric: 'tabular-nums' }}>{formatWon(total)}</span>
    </div>
  );
}

const hasHighlight = (h: Highlight) => !!(h.title || h.amount != null || h.text);

function HighlightBox({ label, color, h }: { label: string; color: string; h: Highlight }) {
  return (
    <div style={{ flex: 1, minWidth: 0, background: T.panel, borderRadius: 14, padding: '14px 16px', borderLeft: `5px solid ${color}` }}>
      <div style={{ fontSize: 12, fontWeight: 800, color }}>{label}</div>
      <div style={{ fontSize: 16, fontWeight: 800, marginTop: 4, wordBreak: 'keep-all' }}>{h.title || '-'}</div>
      {h.amount != null && <div style={{ fontSize: 18, fontWeight: 800, color, marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>{formatWon(h.amount)}</div>}
      {h.text && <div style={{ fontSize: 13, lineHeight: 1.6, color: T.sub, marginTop: 6, whiteSpace: 'pre-wrap' }}>{h.text}</div>}
    </div>
  );
}
