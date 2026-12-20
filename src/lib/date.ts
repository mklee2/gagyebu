/** 날짜는 'YYYY-MM-DD' 문자열(로컬 기준)로 저장해 시간대 문제를 없앤다. */
export type ISODate = string;
export type YM = string; // 'YYYY-MM'

const pad = (n: number) => String(n).padStart(2, '0');

export function toISO(d: Date): ISODate {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export function fromISO(s: ISODate): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}
export function today(): ISODate {
  return toISO(new Date());
}
export function ymOf(s: ISODate): YM {
  return s.slice(0, 7);
}
export function addDays(s: ISODate, n: number): ISODate {
  const d = fromISO(s);
  d.setDate(d.getDate() + n);
  return toISO(d);
}
/** 일요일 시작 주 (엑셀과 동일: SUN~SAT) */
export function weekStart(s: ISODate): ISODate {
  const d = fromISO(s);
  d.setDate(d.getDate() - d.getDay());
  return toISO(d);
}
export function weekDays(start: ISODate): ISODate[] {
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}
export function addMonths(ym: YM, n: number): YM {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}
export function monthLabel(ym: YM): string {
  const [y, m] = ym.split('-').map(Number);
  return `${y}년 ${m}월`;
}
export const DOW = ['일', '월', '화', '수', '목', '금', '토'];
export function dayLabel(s: ISODate): string {
  const d = fromISO(s);
  return `${d.getMonth() + 1}/${d.getDate()} (${DOW[d.getDay()]})`;
}
/** "N월 N주차": 주의 목요일이 속한 달 기준 (일~토 주) */
export function weekLabel(start: ISODate): string {
  const thu = fromISO(addDays(start, 4));
  const nth = Math.ceil(thu.getDate() / 7);
  return `${thu.getMonth() + 1}월 ${nth}주차`;
}
