import type { ShortRoadmap, YearlyRoadmap } from '@/lib/types';
import { formatWon } from '@/lib/money';
import { shortTotals, yearlySeries } from '@/lib/roadmap';
import { SHARE_WIDTH } from '@/lib/exportImage';
import { T } from './theme';

const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);
const n = (x: number | null) => x ?? 0;
const fmt = (v: number) => (v === 0 ? '0' : v.toLocaleString('ko-KR'));

function Feedback({ text }: { text: string }) {
  if (!text.trim()) return null;
  return (
    <div style={{ background: T.panel, borderRadius: 12, padding: '12px 14px', marginTop: 16 }}>
      <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 6 }}>피드백</div>
      <div style={{ fontSize: 14, lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>{text}</div>
    </div>
  );
}

const cell: React.CSSProperties = { padding: '6px 8px', textAlign: 'right', fontVariantNumeric: 'tabular-nums', borderBottom: `1px solid ${T.line}` };
const head: React.CSSProperties = { ...cell, textAlign: 'left', fontWeight: 800, background: T.panel };

export function ShortRoadmapCard({ r }: { r: ShortRoadmap }) {
  const t = shortTotals(r);
  const income = (i: number) => t.incomeByMonth[i];
  return (
    <div style={{ width: SHARE_WIDTH, background: T.bg, color: T.text, fontFamily: T.font, padding: 28, boxSizing: 'border-box' }}>
      <div style={{ borderBottom: `3px solid ${T.primary}`, paddingBottom: 12, marginBottom: 18 }}>
        <div style={{ fontSize: 26, fontWeight: 800 }}>{r.year}년 단기 로드맵</div>
        <div style={{ fontSize: 14, color: T.sub, marginTop: 4 }}>월별 수입 · 지출 · 저축 계획</div>
      </div>
      <div style={{ display: 'flex', gap: 10, marginBottom: 16 }}>
        {[['연간 목표 저축', formatWon(t.annualTarget), T.text], ['실 저축 합계', formatWon(t.annualActual), T.income], ['달성률', `${t.annualTarget ? Math.round((t.annualActual / t.annualTarget) * 1000) / 10 : 0}%`, T.primary]].map(([l, v, c]) => (
          <div key={l as string} style={{ flex: 1, background: T.panel, borderRadius: 12, padding: '12px 14px' }}>
            <div style={{ fontSize: 12, color: T.sub, fontWeight: 700 }}>{l}</div>
            <div style={{ fontSize: 18, fontWeight: 800, color: c as string, marginTop: 4 }}>{v}</div>
          </div>
        ))}
      </div>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
        <thead>
          <tr>
            {['월', '수입', '지출', '목표 저축', '실 저축', '오차', '이벤트'].map((h) => <th key={h} style={{ ...head, textAlign: h === '이벤트' ? 'left' : 'right' }}>{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {MONTHS.map((m, i) => (
            <tr key={m}>
              <td style={{ ...cell, textAlign: 'left', fontWeight: 700 }}>{m}월</td>
              <td style={cell}>{fmt(income(i))}</td>
              <td style={cell}>{fmt(n(r.expenses[i]))}</td>
              <td style={{ ...cell, color: t.targetByMonth[i] < 0 ? T.expense : T.text }}>{fmt(t.targetByMonth[i])}</td>
              <td style={cell}>{fmt(n(r.actual[i]))}</td>
              <td style={{ ...cell, color: t.diffByMonth[i] < 0 ? T.expense : t.diffByMonth[i] > 0 ? T.positive : T.sub }}>{fmt(t.diffByMonth[i])}</td>
              <td style={{ ...cell, textAlign: 'left', color: T.sub, whiteSpace: 'pre-wrap' }}>{r.events[i] || ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Feedback text={r.feedback} />
    </div>
  );
}

export function YearlyRoadmapCard({ r, title }: { r: YearlyRoadmap; title: string }) {
  const s = yearlySeries(r);
  return (
    <div style={{ width: SHARE_WIDTH, background: T.bg, color: T.text, fontFamily: T.font, padding: 28, boxSizing: 'border-box' }}>
      <div style={{ borderBottom: `3px solid ${T.primary}`, paddingBottom: 12, marginBottom: 18 }}>
        <div style={{ fontSize: 26, fontWeight: 800 }}>{title}</div>
        <div style={{ fontSize: 14, color: T.sub, marginTop: 4 }}>{r.startYear}년부터 · 현재 자산 {formatWon(r.startAsset)} · 수익률을 반영한 연합계</div>
      </div>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
        <thead>
          <tr>
            {['연도', '나이', '아이', '현자산', '연저축', '수익률', '연합계', '이벤트'].map((h) => <th key={h} style={{ ...head, textAlign: h === '이벤트' ? 'left' : 'right' }}>{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {s.map((row) => (
            <tr key={row.year}>
              <td style={{ ...cell, textAlign: 'left', fontWeight: 700 }}>{row.year}</td>
              <td style={cell}>{row.age}</td>
              <td style={cell}>{row.childAge}</td>
              <td style={cell}>{fmt(Math.round(row.asset))}</td>
              <td style={cell}>{fmt(row.saving)}</td>
              <td style={cell}>{Math.round(row.rate * 1000) / 10}%</td>
              <td style={{ ...cell, fontWeight: 800 }}>{fmt(Math.round(row.end))}</td>
              <td style={{ ...cell, textAlign: 'left', color: T.sub, whiteSpace: 'pre-wrap' }}>{row.event || ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Feedback text={r.feedback} />
    </div>
  );
}
