import type { ShortRoadmap, YearlyRoadmap } from '@/lib/types';
import { formatWon } from '@/lib/money';
import { shortTotals, yearlySeries } from '@/lib/roadmap';
import { SHARE_WIDTH } from '@/lib/exportImage';
import { T } from './theme';

const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);
const n = (x: number | null) => x ?? 0;
const fmt = (v: number) => (v === 0 ? '0' : v.toLocaleString('ko-KR'));

export function Feedback({ text }: { text?: string }) {
  if (!text || !text.trim()) return null;
  return (
    <div style={{ background: T.panel, borderRadius: 12, padding: '12px 14px', marginTop: 16 }}>
      <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 6 }}>피드백</div>
      <div style={{ fontSize: 14, lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>{text}</div>
    </div>
  );
}

const cell: React.CSSProperties = { padding: '6px 8px', textAlign: 'right', fontVariantNumeric: 'tabular-nums', borderBottom: `1px solid ${T.line}` };
const head: React.CSSProperties = { ...cell, textAlign: 'left', fontWeight: 800, background: T.panel };

export function ShortRoadmapCard({ r, feedback, period = 'month' }: { r: ShortRoadmap; feedback?: string; period?: 'month' | 'year' }) {
  const t = shortTotals(r);
  const income = (i: number) => t.incomeByMonth[i];
  return (
    <div style={{ width: SHARE_WIDTH, background: T.bg, color: T.text, fontFamily: T.font, padding: 28, boxSizing: 'border-box' }}>
      <div style={{ borderBottom: `3px solid ${T.primary}`, paddingBottom: 12, marginBottom: 18 }}>
        <div style={{ fontSize: 26, fontWeight: 800 }}>{r.year}년 {period === 'month' && r.month ? `${r.month}월 ` : ''}단기 로드맵</div>
        <div style={{ fontSize: 14, color: T.sub, marginTop: 4 }}>월별 수입 · 지출 · 저축 계획</div>
      </div>
      <div style={{ display: 'flex', gap: 10, marginBottom: 16 }}>
        {[['연간 목표 저축', formatWon(t.annualTarget), T.text], ['실 저축 합계', formatWon(t.annualActual), T.income], ['달성률', `${t.annualTarget ? Math.round((t.annualActual / t.annualTarget) * 1000) / 10 : 0}%`, T.primary]].map(([l, v, c]) => (
          <div key={l as string} data-mask={`단기 · ${l}`} style={{ flex: 1, background: T.panel, borderRadius: 12, padding: '12px 14px' }}>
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
              <td data-mask="단기 · 수입" style={cell}>{fmt(income(i))}</td>
              <td data-mask="단기 · 지출" style={cell}>{fmt(n(r.expenses[i]))}</td>
              <td data-mask="단기 · 목표 저축" style={{ ...cell, color: t.targetByMonth[i] < 0 ? T.expense : T.text }}>{fmt(t.targetByMonth[i])}</td>
              <td data-mask="단기 · 실 저축" style={cell}>{fmt(n(r.actual[i]))}</td>
              <td data-mask="단기 · 오차" style={{ ...cell, color: t.diffByMonth[i] < 0 ? T.expense : t.diffByMonth[i] > 0 ? T.positive : T.sub }}>{fmt(t.diffByMonth[i])}</td>
              <td style={{ ...cell, textAlign: 'left', color: T.sub, whiteSpace: 'pre-wrap' }}>{r.events[i] || ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Feedback text={feedback} />
    </div>
  );
}

export function YearlyRoadmapCard({ r, title, feedback }: { r: YearlyRoadmap; title: string; feedback?: string }) {
  const s = yearlySeries(r);
  const chunks: (typeof s)[] = [];
  // 이미지 폭(720px)에 맞게 5년씩 나눈다. 10년씩 넣으면 오른쪽이 잘린다
  for (let i = 0; i < s.length; i += 5) chunks.push(s.slice(i, i + 5));
  const lab: React.CSSProperties = { ...cell, textAlign: 'left', fontWeight: 700, color: T.sub, whiteSpace: 'nowrap' };
  return (
    <div style={{ width: SHARE_WIDTH, background: T.bg, color: T.text, fontFamily: T.font, padding: 28, boxSizing: 'border-box' }}>
      <div style={{ borderBottom: `3px solid ${T.primary}`, paddingBottom: 12, marginBottom: 18 }}>
        <div style={{ fontSize: 26, fontWeight: 800 }}>{title}</div>
        <div data-mask={`${title} · 현재 자산`} style={{ fontSize: 14, color: T.sub, marginTop: 4 }}>{r.startYear}년부터 · 현재 자산 {formatWon(r.startAsset)}</div>
      </div>
      {chunks.map((group, gi) => (
        <table key={gi} style={{ width: '100%', tableLayout: 'fixed', borderCollapse: 'collapse', fontSize: 11, marginBottom: 14 }}>
          <tbody>
            <tr>
              <td style={{ ...head, whiteSpace: 'nowrap' }}>년</td>
              {group.map((row) => <td key={row.year} style={{ ...head, textAlign: 'right' }}>{row.year}년</td>)}
            </tr>
            <tr><td style={lab}>나이</td>{group.map((row) => <td key={row.year} style={cell}>{row.age}</td>)}</tr>
            <tr><td style={lab}>아이 나이</td>{group.map((row) => <td key={row.year} style={cell}>{row.childAge}</td>)}</tr>
            <tr data-mask={`${title} · 현 자산`}><td style={lab}>1.현 자산</td>{group.map((row) => <td key={row.year} style={cell}>{fmt(Math.round(row.asset))}</td>)}</tr>
            <tr data-mask={`${title} · 연저축액(수익금)`}><td style={lab}>2.연저축액(수익금)</td>{group.map((row) => <td key={row.year} style={cell}>{fmt(row.saving)}</td>)}</tr>
            <tr data-mask={`${title} · 합계`}><td style={lab}>합계</td>{group.map((row) => <td key={row.year} style={cell}>{fmt(Math.round(row.total))}</td>)}</tr>
            <tr><td style={lab}>3.수익률</td>{group.map((row) => <td key={row.year} style={cell}>{Math.round(row.rate * 1000) / 10}%</td>)}</tr>
            <tr data-mask={`${title} · 연합계`}><td style={{ ...lab, color: T.text }}>연합계</td>{group.map((row) => <td key={row.year} style={{ ...cell, fontWeight: 800 }}>{fmt(Math.round(row.end))}</td>)}</tr>
            <tr><td style={lab}>이벤트</td>{group.map((row) => <td key={row.year} style={{ ...cell, textAlign: 'left', color: T.sub, whiteSpace: 'pre-wrap', minWidth: 60 }}>{row.event || ''}</td>)}</tr>
          </tbody>
        </table>
      ))}
      <Feedback text={feedback} />
    </div>
  );
}

/** 단기·중기·장기와 통합 피드백을 한 장으로 이어 붙인 이미지 */
export function RoadmapFullCard({ year, month, short, mid, long, feedback, period = 'month' }: { year: number; month: number; short: ShortRoadmap; mid: YearlyRoadmap; long: YearlyRoadmap; feedback?: string; period?: 'month' | 'year' }) {
  const ym = period === 'month' ? `${month}월 ` : '';
  return (
    <div style={{ width: SHARE_WIDTH, background: T.bg, color: T.text, fontFamily: T.font, boxSizing: 'border-box' }}>
      <div style={{ padding: '28px 28px 0' }}>
        <div style={{ fontSize: 30, fontWeight: 800 }}>{year}년 {ym}로드맵</div>
        <div style={{ fontSize: 14, color: T.sub, marginTop: 4 }}>단기 · 중기 · 장기와 이번 달 피드백</div>
      </div>
      <ShortRoadmapCard r={short} />
      <YearlyRoadmapCard r={mid} title={`${year}년 ${ym}중기 로드맵`} />
      <YearlyRoadmapCard r={long} title={`${year}년 ${ym}장기 로드맵`} />
      <div style={{ padding: '0 28px 28px' }}>
        <Feedback text={feedback} />
      </div>
    </div>
  );
}

