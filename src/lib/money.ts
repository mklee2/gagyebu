/**
 * 금액은 항상 "원" 단위 정수(Number.isSafeInteger)로만 다룬다.
 * 부동소수 연산을 피하기 위해 모든 합계는 이 파일의 함수를 사용한다.
 */
export type Won = number;

export class MoneyError extends Error {}

export function assertWon(n: unknown): asserts n is Won {
  if (typeof n !== 'number' || !Number.isSafeInteger(n)) {
    throw new MoneyError(`잘못된 금액: ${String(n)}`);
  }
}

/** 정수 합계. 하나라도 정수가 아니면 예외. */
export function sum(values: Iterable<Won>): Won {
  let total = 0;
  for (const v of values) {
    assertWon(v);
    total += v;
  }
  if (!Number.isSafeInteger(total)) throw new MoneyError('합계가 너무 큽니다');
  return total;
}

export function sumBy<T>(items: Iterable<T>, pick: (t: T) => Won): Won {
  let total = 0;
  for (const it of items) {
    const v = pick(it);
    assertWon(v);
    total += v;
  }
  if (!Number.isSafeInteger(total)) throw new MoneyError('합계가 너무 큽니다');
  return total;
}

/**
 * 사용자 입력 금액 파싱.
 * 허용: "12000", "12,000", "₩12,000", "12000원", "1.2만", "3만 5천", "150만", "1억 2000만"
 * 거부: 음수, 원 단위 미만 소수, 빈 값, 문자
 */
export function parseWon(input: string): Won | null {
  if (input == null) return null;
  let s = String(input).trim().replace(/[₩,\s]/g, '').replace(/원$/, '');
  if (s === '') return null;
  if (/^\d+$/.test(s)) {
    const n = Number(s);
    return Number.isSafeInteger(n) ? n : null;
  }
  // 한국어 단위 (억, 만, 천, 백)
  const units: Record<string, bigint> = { 억: 100000000n, 만: 10000n, 천: 1000n, 백: 100n };
  const re = /(\d+(?:\.\d+)?)(억|만|천|백)?/gy;
  let total = 0n;
  let m: RegExpExecArray | null;
  let consumed = 0;
  let sawUnit = false;
  re.lastIndex = 0;
  while ((m = re.exec(s)) !== null) {
    if (m[0] === '') break;
    consumed = re.lastIndex;
    const unit = m[2] ? units[m[2]] : 1n;
    if (m[2]) sawUnit = true;
    const part = decimalTimes(m[1], unit);
    if (part == null) return null;
    total += part;
    if (total < 0n) return null;
  }
  if (consumed !== s.length || !sawUnit) return null;
  const n = Number(total);
  return Number.isSafeInteger(n) ? n : null;
}

/** "1.25" * 10000 를 정확히 계산 (원 단위로 나누어떨어지지 않으면 거부) */
function decimalTimes(dec: string, unit: bigint): bigint | null {
  const [i, f = ''] = dec.split('.');
  const scale = 10n ** BigInt(f.length);
  const num = BigInt(i + f) * unit;
  if (num % scale !== 0n) return null; // 원 단위 미만 금액
  return num / scale;
}

export function safeParseWon(input: string): Won | null {
  try {
    return parseWon(input);
  } catch {
    return null;
  }
}

const fmt = new Intl.NumberFormat('ko-KR');
export function formatWon(n: Won, opts: { sign?: boolean; unit?: boolean } = {}): string {
  const { sign = false, unit = true } = opts;
  const abs = fmt.format(Math.abs(n));
  const prefix = n < 0 ? '-' : sign && n > 0 ? '+' : '';
  return `${prefix}${abs}${unit ? '원' : ''}`;
}

/** 축약 표시: 1,234,000 → 123.4만 */
export function formatCompact(n: Won): string {
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (abs >= 100000000) return `${sign}${trim(abs / 100000000)}억`;
  if (abs >= 10000) return `${sign}${trim(abs / 10000)}만`;
  return `${sign}${fmt.format(abs)}`;
}
function trim(x: number) {
  return (Math.round(x * 10) / 10).toString();
}
