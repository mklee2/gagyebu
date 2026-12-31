import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { formatWon, parseWon, safeParseWon, sum, MoneyError } from '../src/lib/money';
import { derive, newMasterKey, openJSON, randomBytes, sealJSON } from '../src/lib/crypto';
import { signIn, signUp, changePassword, AuthError } from '../src/db/auth';
import { loadAll, putMany } from '../src/db/repo';
import { makeBackup, readBackup } from '../src/lib/backup';
import { buildMonthIndex } from '../src/store/selectors';
import { defaultCategories } from '../src/lib/defaults';
import { parseWorkbook } from '../src/import/excel';
import { weekLabel } from '../src/lib/date';

describe('money', () => {
  it('parses Korean amounts exactly', () => {
    expect(parseWon('12,000')).toBe(12000);
    expect(parseWon('₩5,900원')).toBe(5900);
    expect(parseWon('1.2만')).toBe(12000);
    expect(parseWon('3만 5천')).toBe(35000);
    expect(parseWon('1억 2000만')).toBe(120000000);
    expect(parseWon('0.1')).toBeNull();
    expect(parseWon('-500')).toBeNull();
    expect(parseWon('abc')).toBeNull();
    expect(safeParseWon('1.23456만')).toBeNull(); // 원 미만
  });
  it('sums integers without float error', () => {
    expect(sum([0.1 * 10, 2])).toBe(3);
    expect(() => sum([0.1, 0.2])).toThrow(MoneyError);
    const many = Array.from({ length: 10000 }, () => 1990);
    expect(sum(many)).toBe(19900000);
  });
  it('formats', () => {
    expect(formatWon(1234000)).toBe('1,234,000원');
    expect(formatWon(-500)).toBe('-500원');
  });
});

describe('dates', () => {
  it('week labels like the excel', () => {
    expect(weekLabel('2026-11-29')).toBe('12월 1주차');
    expect(weekLabel('2026-03-29')).toBe('4월 1주차');
  });
});

describe('crypto & auth', () => {
  it('seal/open roundtrip', async () => {
    const { key } = await newMasterKey();
    const s = await sealJSON(key, { a: 1, b: '가' });
    expect(await openJSON(key, s)).toEqual({ a: 1, b: '가' });
    const other = await newMasterKey();
    await expect(openJSON(other.key, s)).rejects.toBeTruthy();
  });
  it('same password+salt gives same verifier', async () => {
    const salt = randomBytes(16);
    expect((await derive('pw12345678', salt, 1000)).verifier).toBe((await derive('pw12345678', salt, 1000)).verifier);
  });
  it('sign up, sign in, wrong password, change password, data stays readable', async () => {
    const s = await signUp('tester', 'abcd1234', '테스터');
    await putMany(s, 'txn', [{ id: 't1', date: '2026-12-01', categoryId: 'variable:외식', memo: '저녁', amount: 23000, createdAt: 1 } as never]);
    await expect(signIn('tester', 'wrong1234')).rejects.toBeInstanceOf(AuthError);
    await expect(signUp('TESTER', 'abcd1234')).rejects.toBeInstanceOf(AuthError);
    await changePassword(s.userId, 'abcd1234', 'newpass99');
    await expect(signIn('tester', 'abcd1234')).rejects.toBeInstanceOf(AuthError);
    const s2 = await signIn('tester', 'newpass99');
    const data = await loadAll(s2);
    expect(data.txns[0].amount).toBe(23000);
  }, 60000);
  it('backup roundtrip', async () => {
    const data = { categories: defaultCategories(), txns: [], budgets: [], plans: [], meals: [], events: [], notes: [], reviews: [], weekHighlights: [], roadmaps: [], moneyPlans: [], yearNotes: [] };
    const b = await makeBackup(data, 'backup-pw');
    expect(JSON.stringify(b)).not.toContain('외식');
    expect((await readBackup(JSON.stringify(b), 'backup-pw')).categories.length).toBe(data.categories.length);
    await expect(readBackup(JSON.stringify(b), 'nope')).rejects.toThrow();
  }, 30000);
});

describe('aggregation', () => {
  it('groups by real date month', () => {
    const cats = defaultCategories();
    const byId = new Map(cats.map((c) => [c.id, c]));
    const idx = buildMonthIndex([
      { id: '1', date: '2026-11-30', categoryId: 'variable:외식', memo: '', amount: 10000, createdAt: 0 },
      { id: '2', date: '2026-12-01', categoryId: 'variable:외식', memo: '', amount: 23000, createdAt: 0 },
      { id: '3', date: '2026-12-05', categoryId: 'fixed:보험', memo: '', amount: 484700, createdAt: 0 },
      { id: '4', date: '2026-12-25', categoryId: 'income:내 급여', memo: '', amount: 3800000, createdAt: 0 },
    ], [{ month: '2026-12', categoryId: 'variable:외식', amount: 100000 }], byId);
    const d = idx.get('2026-12')!;
    expect(d.variable).toBe(23000);
    expect(d.fixed).toBe(484700);
    expect(d.expense).toBe(507700);
    expect(d.income).toBe(3800000);
    expect(d.balance).toBe(3800000 - 507700);
    expect(d.budget.variable).toBe(100000);
    expect(idx.get('2026-11')!.expense).toBe(10000);
  });
});

const XLSX_PATH = process.env.GAGYEBU_XLSX;
describe.skipIf(!XLSX_PATH || !existsSync(XLSX_PATH))('excel import (user file)', () => {
  it('matches every weekly total cell', () => {
    const r = parseWorkbook(new Uint8Array(readFileSync(XLSX_PATH!)));
    expect(r.weekChecks.length).toBeGreaterThan(40);
    for (const w of r.weekChecks) expect(w.parsed, `${w.sheet} ${w.title}`).toBe(w.excel);
    // 12월 1주차 외식: 배달 23,000 (11/29) + 피자,파스타 36,200 (12/5)
    const eat = r.txns.filter((t) => t.categoryId === 'variable:외식' && t.date >= '2026-11-29' && t.date <= '2026-12-05');
    expect(eat.map((t) => t.amount).sort()).toEqual([23000, 36200]);
    expect(r.meals.find((m) => m.id === '2026-11-29:dinner')?.text).toBe('생채비빔밥');
    expect(r.budgets.find((b) => b.id === '2026-12:fixed:용돈')?.amount).toBe(400000 + 400000 + 24000);
    expect(r.txns.find((t) => t.id === 'x:inc:2026-11:income:남편 급여')?.amount).toBe(5230000);
  });
});
