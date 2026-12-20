import * as XLSX from 'xlsx';
import { categoryId, colorFor, MONTHLY_ALIAS } from '@/lib/defaults';
import type { Budget, Category, CategoryGroup, DayEvent, Meal, MealSlot, Plan, Txn } from '@/lib/types';
import { addDays, toISO, ymOf, type ISODate, type YM } from '@/lib/date';
import { sumBy } from '@/lib/money';

export interface ImportWarning {
  sheet: string;
  cell?: string;
  message: string;
}

export interface ReconRow {
  month: YM;
  category: string;
  group: CategoryGroup;
  excel: number; // 엑셀 월말정산 '실제' 값(캐시)
  app: number; // 앱(실제 날짜 기준) 계산값
}

export interface ImportResult {
  categories: Category[];
  txns: Txn[];
  budgets: Budget[];
  plans: Plan[];
  meals: Meal[];
  events: DayEvent[];
  warnings: ImportWarning[];
  recon: ReconRow[];
  stats: { weeks: number; months: number; sheets: number };
  weekChecks: { sheet: string; title: string; start: ISODate; excel: number; parsed: number }[];
}

/* ---------- cell helpers ---------- */
type Sheet = XLSX.WorkSheet;
const addr = (r: number, c: number) => XLSX.utils.encode_cell({ r, c }); // 0-based
function cell(ws: Sheet, r: number, c: number): XLSX.CellObject | undefined {
  return ws[addr(r, c)];
}
function str(ws: Sheet, r: number, c: number): string {
  const x = cell(ws, r, c);
  if (!x || x.v == null) return '';
  if (x.v instanceof Date) return '';
  return String(x.v).replace(/\r/g, '').trim();
}
/** 엑셀 숫자 → 원 단위 정수. 숫자가 아니면 null */
function won(ws: Sheet, r: number, c: number, warnings: ImportWarning[], sheet: string): number | null {
  const x = cell(ws, r, c);
  if (!x || x.v == null) return null;
  let v: unknown = x.v;
  if (typeof v === 'string') {
    const s = v.replace(/[,\s원₩]/g, '');
    if (s === '' || s === '`' || s === '-') return null;
    if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
    v = Number(s);
  }
  if (typeof v !== 'number' || !Number.isFinite(v)) return null;
  const n = Math.round(v);
  if (Math.abs(n - v) > 1e-6) {
    warnings.push({ sheet, cell: addr(r, c), message: `소수 금액 ${v} → ${n}원으로 반올림` });
  }
  return n;
}
function dateAt(ws: Sheet, r: number, c: number): ISODate | null {
  const x = cell(ws, r, c);
  if (!x) return null;
  if (x.v instanceof Date) return toISO(x.v);
  if (typeof x.v === 'number' && x.v > 30000 && x.v < 80000) {
    const d = XLSX.SSF.parse_date_code(x.v);
    return `${d.y}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}`;
  }
  return null;
}
function rangeOf(ws: Sheet) {
  return XLSX.utils.decode_range(ws['!ref'] ?? 'A1:A1');
}

/* 요일별 (라벨열, 값열) : D/E, F/G, H/I, J/K, L/M, N/O, P/Q  (0-based 3..16) */
const DAY_COLS = Array.from({ length: 7 }, (_, i) => ({ label: 3 + i * 2, value: 4 + i * 2 }));
const COL = { A: 0, B: 1, C: 2, D: 3, E: 4, F: 5 };

const SLOT: Record<string, MealSlot> = { 아침: 'breakfast', 점심: 'lunch', 저녁: 'dinner' };
const isBlank = (s: string) => s === '' || s === '`';

/* ---------- 카테고리 레지스트리 ---------- */
class Cats {
  map = new Map<string, Category>();
  counters: Record<CategoryGroup, number> = { income: 0, fixed: 0, variable: 0 };
  get(group: CategoryGroup, rawName: string): Category {
    const name = rawName.replace(/\s+/g, ' ').trim();
    const id = categoryId(group, name);
    let c = this.map.get(id);
    if (!c) {
      c = { id, name, group, order: this.counters[group]++, color: colorFor(this.map.size) };
      this.map.set(id, c);
    }
    return c;
  }
}

/* ---------- 주간 시트 ---------- */
interface WeekBuf { sheet: string; title: string; txns: Txn[]; plans: Plan[]; meals: Meal[]; events: DayEvent[] }
const weekSize = (w: WeekBuf) => w.txns.length * 3 + w.meals.length + w.plans.length + w.events.length;

function parseWeekly(ws: Sheet, sheet: string, cats: Cats, out: ImportResult, weeks: Map<ISODate, WeekBuf>) {
  const range = rangeOf(ws);
  const headers: number[] = [];
  for (let r = range.s.r; r <= range.e.r; r++) {
    if (/\d+\s*월\s*\d+\s*주차/.test(str(ws, r, COL.A))) headers.push(r);
  }
  headers.forEach((h, idx) => {
    const end = idx + 1 < headers.length ? headers[idx + 1] - 1 : range.e.r;
    const title = str(ws, h, COL.A);
    // 날짜: 헤더 다음 행. 일요일 날짜 기준으로 나머지를 채움(누락/오타 대비)
    const dates: (ISODate | null)[] = DAY_COLS.map((d) => dateAt(ws, h + 1, d.label) ?? dateAt(ws, h + 1, d.value));
    const sunIdx = dates.findIndex((d) => d);
    if (sunIdx < 0) {
      out.warnings.push({ sheet, cell: addr(h, 0), message: `${title}: 날짜를 찾을 수 없어 건너뜀` });
      return;
    }
    const sun = addDays(dates[sunIdx]!, -sunIdx);
    const days = DAY_COLS.map((_, i) => addDays(sun, i));
    dates.forEach((d, i) => {
      if (d && d !== days[i]) out.warnings.push({ sheet, cell: addr(h + 1, DAY_COLS[i].label), message: `${title}: 날짜 ${d}가 연속되지 않아 ${days[i]}로 처리` });
    });
    const buf: WeekBuf = { sheet, title, txns: [], plans: [], meals: [], events: [] };

    let section: '' | 'meal' | 'event' | 'plan' | 'expense' = '';
    let group: CategoryGroup = 'fixed';
    for (let r = h + 2; r <= end; r++) {
      const a = str(ws, r, COL.A);
      const b = str(ws, r, COL.B);
      const c = str(ws, r, COL.C);
      if (a === '식단') section = 'meal';
      else if (a === '이벤트') section = 'event';
      else if (a === '예산') section = 'plan';
      else if (a === '항목') { section = 'expense'; continue; }
      else if (a === '총계') {
        if (section === 'plan') section = '';
        else if (section === 'expense') {
          // 엑셀의 주간 '총계'(R열, 캐시값)와 파싱 합계를 대조
          const excelTotal = won(ws, r, 17, out.warnings, sheet);
          const mine = sumBy(buf.txns, (t) => t.amount);
          out.weekChecks.push({ sheet, title, start: sun, excel: excelTotal ?? 0, parsed: mine });
          if ((excelTotal ?? 0) !== mine) out.warnings.push({ sheet, cell: addr(r, 17), message: `${title} 총계 불일치: 엑셀 ${excelTotal} / 변환 ${mine}` });
        }
        continue;
      }
      if (b.endsWith('총계')) continue;
      if (b === '고정') group = 'fixed';
      else if (b === '변동') group = 'variable';

      if (section === 'meal') {
        DAY_COLS.forEach((d, i) => {
          const slot = SLOT[str(ws, r, d.label)];
          const text = str(ws, r, d.value);
          if (!slot || isBlank(text) || text.toUpperCase() === 'X') return;
          buf.meals.push({ id: `${days[i]}:${slot}`, date: days[i], slot, text });
        });
      } else if (section === 'event') {
        DAY_COLS.forEach((d, i) => {
          const text = [str(ws, r, d.label), str(ws, r, d.value)].filter((s) => !isBlank(s)).join(' ');
          if (!text) return;
          const prev = buf.events.find((e) => e.date === days[i]);
          if (prev) prev.text += `\n${text}`;
          else buf.events.push({ id: days[i], date: days[i], text });
        });
      } else if (section === 'plan') {
        DAY_COLS.forEach((d, i) => {
          const memo = str(ws, r, d.label);
          const amount = won(ws, r, d.value, out.warnings, sheet);
          if (isBlank(memo) && (amount == null || amount === 0)) return;
          buf.plans.push({ id: `x:${days[i]}:${r}:${i}`, date: days[i], memo: isBlank(memo) ? '' : memo, amount: amount ?? 0 });
        });
      } else if (section === 'expense' && c) {
        const cat = cats.get(group, c);
        DAY_COLS.forEach((d, i) => {
          const amount = won(ws, r, d.value, out.warnings, sheet);
          if (amount == null || amount === 0) return;
          if (amount < 0) out.warnings.push({ sheet, cell: addr(r, d.value), message: `음수 지출 ${amount} (환불로 처리)` });
          const memo = str(ws, r, d.label);
          buf.txns.push({
            id: `x:${days[i]}:${cat.id}:${i}:${r}`,
            date: days[i],
            categoryId: cat.id,
            memo: isBlank(memo) ? '' : memo,
            amount,
            source: 'excel-weekly',
            createdAt: 0,
          });
        });
      }
    }
    const prev = weeks.get(sun);
    if (prev) {
      const keepNew = weekSize(buf) > weekSize(prev);
      const kept = keepNew ? buf : prev, dropped = keepNew ? prev : buf;
      if (weekSize(dropped) > 0) {
        out.warnings.push({ sheet, cell: addr(h, 0), message: `${sun}~ 주가 '${prev.sheet}'(${prev.title})와 '${sheet}'(${title})에 중복 → 내용이 더 많은 '${kept.sheet}' 사용` });
      }
      weeks.set(sun, kept);
    } else weeks.set(sun, buf);
  });
}

/* ---------- 월말정산 시트 ---------- */
interface MonthlyCell { month: YM; group: CategoryGroup; name: string; budget: number | null; actual: number | null; literal: boolean; aliased: boolean }

function parseMonthly(ws: Sheet, sheet: string, ym: YM, cats: Cats, out: ImportResult, monthly: MonthlyCell[]) {
  const range = rangeOf(ws);
  let section: 'income' | 'expense' = 'income';
  let group: CategoryGroup = 'income';
  const budgetAcc = new Map<string, number>();
  out.stats.months++;
  for (let r = range.s.r; r <= Math.min(range.e.r, 80); r++) {
    const a = str(ws, r, COL.A);
    const b = str(ws, r, COL.B);
    const c = str(ws, r, COL.C);
    if (a === '수입') section = 'income';
    if (a === '지출') section = 'expense';
    if (a === '총계' && section === 'expense') break;
    if (b === '고정') group = section === 'income' ? 'income' : 'fixed';
    else if (b === '변동') group = section === 'income' ? 'income' : 'variable';
    if (!c) continue;
    const budget = won(ws, r, COL.D, out.warnings, sheet);
    const actual = won(ws, r, COL.E, out.warnings, sheet);
    const name = section === 'income' ? c : (MONTHLY_ALIAS[c] ?? c);
    const g: CategoryGroup = section === 'income' ? 'income' : group;
    const cat = cats.get(g, name);
    const ec = cell(ws, r, COL.E);
    monthly.push({ month: ym, group: g, name: cat.name, budget, actual, literal: !!ec && !ec.f, aliased: c in MONTHLY_ALIAS });
    if (budget != null) budgetAcc.set(cat.id, (budgetAcc.get(cat.id) ?? 0) + budget);
    if (g === 'income' && actual) {
      out.txns.push({
        id: `x:inc:${ym}:${cat.id}`,
        date: `${ym}-01`,
        categoryId: cat.id,
        memo: '월말정산 수입',
        amount: actual,
        source: 'excel-monthly',
        createdAt: 0,
      });
    }
  }
  budgetAcc.forEach((amount, cid) => {
    out.budgets.push({ id: `${ym}:${cid}`, month: ym, categoryId: cid, amount });
  });
}

/* ---------- 진입점 ---------- */
export function parseWorkbook(data: ArrayBuffer | Uint8Array): ImportResult {
  const wb = XLSX.read(data, { type: 'array', cellDates: true, cellFormula: true });
  const out: ImportResult = {
    categories: [], txns: [], budgets: [], plans: [], meals: [], events: [], warnings: [], recon: [],
    stats: { weeks: 0, months: 0, sheets: 0 },
    weekChecks: [],
  };
  const cats = new Cats();
  const weeks = new Map<ISODate, WeekBuf>();
  const monthly: MonthlyCell[] = [];

  // 월말정산을 먼저 읽어 카테고리 순서를 엑셀 월말정산 순서로 맞춘다 (최근 월 우선)
  const monthlySheets: { name: string; ym: YM }[] = [];
  const weeklySheets: string[] = [];
  for (const name of wb.SheetNames) {
    const m = name.match(/(\d{2,4})년\s*(\d{1,2})월\s*월말정산/);
    if (m) {
      const y = m[1].length === 2 ? 2000 + Number(m[1]) : Number(m[1]);
      monthlySheets.push({ name, ym: `${y}-${String(Number(m[2])).padStart(2, '0')}` });
    } else if (/주간/.test(name) && /(예정산|예산|식단)/.test(name)) {
      weeklySheets.push(name);
    }
  }
  monthlySheets.sort((a, b) => b.ym.localeCompare(a.ym));
  for (const s of monthlySheets) parseMonthly(wb.Sheets[s.name], s.name, s.ym, cats, out, monthly);
  for (const s of weeklySheets) parseWeekly(wb.Sheets[s], s, cats, out, weeks);
  for (const w of weeks.values()) {
    out.txns.push(...w.txns); out.plans.push(...w.plans); out.meals.push(...w.meals); out.events.push(...w.events);
  }
  out.stats.weeks = weeks.size;
  out.stats.sheets = monthlySheets.length + weeklySheets.length;

  // 월말정산에만 직접 입력된 지출(수식 아님, 주간 시트에 해당 월 기록 없음; 예: 세금) → 월 1일 거래로 생성
  // 용돈/보험처럼 주간 시트에 실제 지급일이 있는 항목은 주간 기록을 사용
  const weeklySum = new Map<string, number>();
  for (const t of out.txns) {
    if (t.source !== 'excel-weekly') continue;
    const k = `${ymOf(t.date)}|${t.categoryId}`;
    weeklySum.set(k, (weeklySum.get(k) ?? 0) + t.amount);
  }
  const direct = new Map<string, number>();
  for (const m of monthly) {
    if (m.group === 'income' || !m.literal || m.aliased || !m.actual) continue;
    const cid = categoryId(m.group, m.name);
    if (weeklySum.get(`${m.month}|${cid}`)) continue;
    direct.set(`${m.month}|${cid}`, (direct.get(`${m.month}|${cid}`) ?? 0) + m.actual);
  }
  direct.forEach((amount, k) => {
    const [ym, cid] = [k.slice(0, 7), k.slice(8)];
    out.txns.push({ id: `x:mon:${ym}:${cid}`, date: `${ym}-01`, categoryId: cid, memo: '월말정산 직접입력', amount, source: 'excel-monthly', createdAt: 0 });
    out.warnings.push({ sheet: `${ym} 월말정산`, message: `${cid.split(':')[1]} ${amount.toLocaleString()}원은 주간 기록이 없어 ${ym}-01 거래로 추가` });
  });

  // 정렬
  out.txns.sort((a, b) => a.date.localeCompare(b.date));
  out.categories = [...cats.map.values()];

  // 정합성: 엑셀 월말정산 '실제'(캐시값) vs 앱(실제 날짜 기준)
  const excelAgg = new Map<string, MonthlyCell & { excel: number }>();
  for (const m of monthly) {
    const k = `${m.month}|${m.group}|${m.name}`;
    const prev = excelAgg.get(k);
    if (prev) prev.excel += m.actual ?? 0;
    else excelAgg.set(k, { ...m, excel: m.actual ?? 0 });
  }
  const months = new Set(monthly.map((m) => m.month));
  const byCat = new Map(out.categories.map((c) => [c.id, c]));
  const appAgg = new Map<string, number>();
  for (const t of out.txns) {
    const ym = ymOf(t.date);
    if (!months.has(ym)) continue;
    const c = byCat.get(t.categoryId)!;
    const k = `${ym}|${c.group}|${c.name}`;
    appAgg.set(k, (appAgg.get(k) ?? 0) + t.amount);
  }
  const keys = new Set([...excelAgg.keys(), ...appAgg.keys()]);
  for (const k of keys) {
    const [month, group, name] = k.split('|');
    const excel = excelAgg.get(k)?.excel ?? 0;
    const app = appAgg.get(k) ?? 0;
    out.recon.push({ month, group: group as CategoryGroup, category: name, excel, app });
  }
  out.recon.sort((a, b) => a.month.localeCompare(b.month) || a.group.localeCompare(b.group) || a.category.localeCompare(b.category));
  return out;
}

export function reconTotals(rows: ReconRow[]) {
  return {
    excel: sumBy(rows, (r) => r.excel),
    app: sumBy(rows, (r) => r.app),
  };
}
