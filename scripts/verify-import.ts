import { readFileSync } from 'node:fs';
import { parseWorkbook } from '../src/import/excel';
import { sumBy } from '../src/lib/money';

const file = process.argv[2];
if (!file) throw new Error('usage: verify-import <xlsx>');
const r = parseWorkbook(new Uint8Array(readFileSync(file)));
console.log('stats', r.stats, 'txns', r.txns.length, 'plans', r.plans.length, 'meals', r.meals.length, 'events', r.events.length, 'budgets', r.budgets.length, 'cats', r.categories.length);
const ok = r.weekChecks.filter((w) => w.excel === w.parsed).length;
console.log(`주간 총계 대조: ${ok}/${r.weekChecks.length} 일치`);
console.log('warnings', r.warnings.length);
for (const w of r.warnings.slice(0, 30)) console.log('  ', w.sheet, w.cell ?? '', w.message);
console.log('\n월별 비교 (엑셀 월말정산 실제 vs 앱 날짜기준) — 차이 있는 항목');
const months = [...new Set(r.recon.map((x) => x.month))];
for (const m of months) {
  const rows = r.recon.filter((x) => x.month === m);
  const ex = rows.filter((x) => x.group !== 'income');
  const e = sumBy(ex, (x) => x.excel), a = sumBy(ex, (x) => x.app);
  console.log(`${m} 지출  엑셀 ${e.toLocaleString()}  앱 ${a.toLocaleString()}  차이 ${(a - e).toLocaleString()}`);
  for (const x of rows) if (x.excel !== x.app) console.log(`     ${x.category.padEnd(12)} 엑셀 ${x.excel.toLocaleString().padStart(11)}  앱 ${x.app.toLocaleString().padStart(11)}`);
}
