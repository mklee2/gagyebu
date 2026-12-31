import { useRef, useState } from 'react';
import { Download, FileSpreadsheet, KeyRound, Loader2, Moon, Plus, Sun, Trash2, Upload, UserX, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/Layout';
import { Card, CardContent, CardHeader, CardTitle, Badge } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Label, Select } from '@/components/ui/input';
import { Sheet } from '@/components/ui/dialog';
import { useStore, flush } from '@/store/store';
import { useCategories } from '@/store/selectors';
import { changePassword, deleteAccount, AuthError } from '@/db/auth';
import { RefreshCw, Cloud, CloudOff } from 'lucide-react';
import { disableSync, enableSync, getMeta } from '@/sync/engine';
import { sync } from '@/sync/controller';
import { syncConfigured } from '@/sync/api';
import { useSyncStatus } from '@/sync/status';
import { download, makeBackup, mergeData, readBackup } from '@/lib/backup';
import { formatWon, sumBy } from '@/lib/money';
import { GROUP_LABEL, colorFor } from '@/lib/defaults';
import { monthLabel, today } from '@/lib/date';
import type { ImportResult } from '@/import/excel';
import type { Category, CategoryGroup, UserData } from '@/lib/types';
import { cn } from '@/lib/utils';

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="설정" subtitle="데이터 가져오기, 백업, 항목과 계정 관리" />
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <ExcelImport />
          <Backup />
          <SyncCard />
          <Appearance />
        </div>
        <div className="space-y-4">
          <Categories />
          <Account />
        </div>
      </div>
    </>
  );
}

/* ---------------- 엑셀 가져오기 ---------------- */
function ExcelImport() {
  const data = useStore((s) => s.data);
  const replace = useStore((s) => s.replace);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [fileName, setFileName] = useState('');
  const ref = useRef<HTMLInputElement>(null);

  const onFile = async (f: File) => {
    setBusy(true);
    try {
      const { parseWorkbook } = await import('@/import/excel');
      const r = parseWorkbook(new Uint8Array(await f.arrayBuffer()));
      if (!r.txns.length && !r.meals.length) throw new Error('가계부 시트를 찾지 못했어요.');
      setFileName(f.name);
      setResult(r);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : '엑셀을 읽지 못했어요.');
    } finally {
      setBusy(false);
      if (ref.current) ref.current.value = '';
    }
  };

  const apply = async () => {
    if (!result) return;
    setBusy(true);
    const now = Date.now();
    const existingCats = new Map(data.categories.map((c) => [c.id, c]));
    const cats = [...data.categories];
    for (const c of result.categories) if (!existingCats.has(c.id)) cats.push(c);
    const months = new Set(result.budgets.map((b) => b.month));
    const next: UserData = {
      categories: cats,
      // 이전에 가져온 엑셀 데이터는 교체, 직접 입력한 기록은 유지
      txns: [...data.txns.filter((t) => !t.source?.startsWith('excel')), ...result.txns.map((t, i) => ({ ...t, createdAt: now + i }))],
      plans: [...data.plans.filter((p) => !p.id.startsWith('x:')), ...result.plans],
      budgets: [...data.budgets.filter((b) => !months.has(b.month)), ...result.budgets],
      meals: mergeById(data.meals, result.meals),
      events: mergeById(data.events, result.events),
      notes: data.notes,
      reviews: data.reviews,
      weekHighlights: data.weekHighlights,
      roadmaps: data.roadmaps,
      moneyPlans: data.moneyPlans,
      yearNotes: data.yearNotes,
    };
    await replace(next);
    setBusy(false);
    setResult(null);
    toast.success(`엑셀에서 ${result.txns.length.toLocaleString()}건을 가져왔어요`);
  };

  const months = result ? [...new Set(result.recon.map((r) => r.month))] : [];
  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2"><FileSpreadsheet className="size-4 text-emerald-600" />엑셀 가계부 가져오기</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground">기존 엑셀(주간식단 및 예정산 / 월말정산 시트)을 그대로 가져와요. 파일은 이 기기 안에서만 읽어요. 다시 가져오면 이전에 가져온 엑셀 데이터만 교체되고 직접 입력한 기록은 유지돼요.</p>
        <input ref={ref} type="file" accept=".xlsx,.xls" className="hidden" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
        <Button variant="outline" className="w-full" disabled={busy} onClick={() => ref.current?.click()}>
          {busy ? <Loader2 className="animate-spin" /> : <Upload />} 엑셀 파일 선택
        </Button>
      </CardContent>
      <Sheet open={!!result} onOpenChange={(o) => !o && setResult(null)} title="가져오기 미리보기" description={fileName} className="sm:max-w-2xl"
        footer={<><Button variant="outline" onClick={() => setResult(null)}>취소</Button><Button className="flex-1" size="lg" onClick={apply} disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : null}가져오기</Button></>}>
        {result && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {[['주차', result.stats.weeks], ['월', result.stats.months], ['거래', result.txns.length], ['예산', result.budgets.length], ['계획', result.plans.length], ['식단', result.meals.length]].map(([l, v]) => (
                <div key={l} className="rounded-xl bg-muted/60 p-2 text-center"><p className="text-[11px] text-muted-foreground">{l}</p><p className="num font-bold">{(v as number).toLocaleString()}</p></div>
              ))}
            </div>
            {(() => {
              const ok = result.weekChecks.filter((w) => w.excel === w.parsed).length;
              const all = ok === result.weekChecks.length;
              return (
                <p className={cn('flex items-start gap-2 rounded-xl p-3', all ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' : 'bg-amber-500/10 text-amber-700')}>
                  {all ? <CheckCircle2 className="mt-0.5 size-4 shrink-0" /> : <AlertTriangle className="mt-0.5 size-4 shrink-0" />}
                  주간 시트 '총계' 대조: {ok}/{result.weekChecks.length}주 일치 {all ? '— 모든 금액이 엑셀과 정확히 같아요.' : ''}
                </p>
              );
            })()}
            {result.warnings.length > 0 && (
              <div>
                <p className="mb-1 font-bold">참고 사항 {result.warnings.length}건</p>
                <ul className="max-h-32 space-y-1 overflow-y-auto rounded-xl bg-muted/50 p-3 text-xs text-muted-foreground">
                  {result.warnings.map((w, i) => <li key={i}>• [{w.sheet}{w.cell ? ` ${w.cell}` : ''}] {w.message}</li>)}
                </ul>
              </div>
            )}
            <div>
              <p className="mb-1 font-bold">월말정산과 비교 (지출)</p>
              <p className="mb-2 text-xs text-muted-foreground">앱은 실제 지출 날짜 기준으로 월을 나눠요. 엑셀은 주차 단위로 합산하거나 직접 입력한 값이 있어 일부 달이 다를 수 있어요.</p>
              <div className="overflow-hidden rounded-xl border">
                <table className="w-full text-xs">
                  <thead className="bg-muted/50 text-muted-foreground"><tr><th className="px-3 py-2 text-left">월</th><th className="px-2 text-right">엑셀</th><th className="px-2 text-right">앱</th><th className="px-3 text-right">차이</th></tr></thead>
                  <tbody className="num">
                    {months.map((m) => {
                      const rows = result.recon.filter((r) => r.month === m && r.group !== 'income');
                      const e = sumBy(rows, (r) => r.excel), a = sumBy(rows, (r) => r.app);
                      const diffs = rows.filter((r) => r.excel !== r.app);
                      return (
                        <tr key={m} className="border-t align-top" title={diffs.map((d) => `${d.category}: 엑셀 ${formatWon(d.excel)} / 앱 ${formatWon(d.app)}`).join('\n')}>
                          <td className="px-3 py-1.5 font-semibold">{monthLabel(m)}</td>
                          <td className="px-2 py-1.5 text-right">{e.toLocaleString()}</td>
                          <td className="px-2 py-1.5 text-right">{a.toLocaleString()}</td>
                          <td className={cn('px-3 py-1.5 text-right', a === e ? 'text-muted-foreground' : 'font-semibold text-amber-600')}>
                            {a === e ? '같음' : (a - e).toLocaleString()}
                            {diffs.length > 0 && <span className="block text-[10px] font-normal text-muted-foreground">{diffs.slice(0, 3).map((d) => d.category).join(', ')}{diffs.length > 3 ? ` 외 ${diffs.length - 3}` : ''}</span>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </Sheet>
    </Card>
  );
}
function mergeById<T extends { id: string }>(a: T[], b: T[]) {
  const m = new Map(a.map((x) => [x.id, x]));
  for (const x of b) m.set(x.id, x);
  return [...m.values()];
}

/* ---------------- 백업 ---------------- */
function Backup() {
  const data = useStore((s) => s.data);
  const replace = useStore((s) => s.replace);
  const [mode, setMode] = useState<null | 'export' | 'import'>(null);
  const [pw, setPw] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [merge, setMerge] = useState(true);
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLInputElement>(null);

  const run = async () => {
    if (pw.length < 4) return toast.error('백업 비밀번호를 입력해 주세요.');
    setBusy(true);
    try {
      if (mode === 'export') {
        await flush();
        const b = await makeBackup(data, pw);
        download(`가계부-백업-${today()}.json`, JSON.stringify(b));
        toast.success('백업 파일을 저장했어요');
      } else if (file) {
        const incoming = await readBackup(await file.text(), pw);
        await replace(merge ? mergeData(data, incoming) : incoming);
        toast.success(`백업을 ${merge ? '합쳤어요' : '복원했어요'} (거래 ${incoming.txns.length.toLocaleString()}건)`);
      }
      setMode(null);
      setPw('');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : '실패했어요');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader><CardTitle>백업 · 기기 간 옮기기</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground">데이터는 이 브라우저에만 저장돼요. PC ↔ 휴대폰으로 옮기거나 안전하게 보관하려면 암호화된 백업 파일을 만들어 다른 기기에서 불러오세요.</p>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" onClick={() => { setMode('export'); setPw(''); }}><Download /> 백업 만들기</Button>
          <Button variant="outline" onClick={() => ref.current?.click()}><Upload /> 백업 불러오기</Button>
        </div>
        <input ref={ref} type="file" accept=".json,application/json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) { setFile(f); setMode('import'); setPw(''); } e.target.value = ''; }} />
      </CardContent>
      <Sheet open={!!mode} onOpenChange={(o) => !o && setMode(null)} title={mode === 'export' ? '백업 만들기' : '백업 불러오기'}
        description={mode === 'export' ? '백업 파일을 잠글 비밀번호를 정해 주세요. 불러올 때 필요해요.' : file?.name}
        footer={<Button className="flex-1" size="lg" onClick={run} disabled={busy}>{busy && <Loader2 className="animate-spin" />}{mode === 'export' ? '저장' : '불러오기'}</Button>}>
        <div className="space-y-3">
          <div><Label>백업 비밀번호</Label><Input type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus onKeyDown={(e) => e.key === 'Enter' && run()} /></div>
          {mode === 'import' && (
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1 text-sm">
              <button type="button" onClick={() => setMerge(true)} className={cn('rounded-lg py-2 font-bold', merge ? 'bg-card shadow-sm' : 'text-muted-foreground')}>현재 데이터와 합치기</button>
              <button type="button" onClick={() => setMerge(false)} className={cn('rounded-lg py-2 font-bold', !merge ? 'bg-card shadow-sm text-destructive' : 'text-muted-foreground')}>모두 바꾸기</button>
            </div>
          )}
        </div>
      </Sheet>
    </Card>
  );
}

/* ---------------- 화면 ---------------- */
function Appearance() {
  const [dark, setDark] = useState(document.documentElement.classList.contains('dark'));
  const toggle = () => {
    const d = !dark;
    setDark(d);
    document.documentElement.classList.toggle('dark', d);
    localStorage.setItem('theme', d ? 'dark' : 'light');
  };
  return (
    <Card>
      <CardContent className="flex items-center justify-between pt-5">
        <div><p className="font-bold">다크 모드</p><p className="text-sm text-muted-foreground">밤에도 눈이 편하게</p></div>
        <Button variant="outline" onClick={toggle}>{dark ? <Moon /> : <Sun />}{dark ? '켜짐' : '꺼짐'}</Button>
      </CardContent>
    </Card>
  );
}

/* ---------------- 항목 관리 ---------------- */
function Categories() {
  const { all } = useCategories();
  const txns = useStore((s) => s.data.txns);
  const upsert = useStore((s) => s.upsert);
  const remove = useStore((s) => s.remove);
  const [group, setGroup] = useState<CategoryGroup>('variable');
  const [name, setName] = useState('');
  const cats = all.filter((c) => c.group === group).sort((a, b) => a.order - b.order);

  const add = () => {
    const n = name.trim();
    if (!n) return;
    if (all.some((c) => c.group === group && c.name === n)) return toast.error('이미 있는 항목이에요.');
    upsert('category', [{ id: `${group}:${n}`, name: n, group, order: Math.max(-1, ...cats.map((c) => c.order)) + 1, color: colorFor(all.length) }]);
    setName('');
  };
  const update = (c: Category, patch: Partial<Category>) => upsert('category', [{ ...c, ...patch }]);
  const del = (c: Category) => {
    const used = txns.filter((t) => t.categoryId === c.id).length;
    if (used) {
      update(c, { archived: !c.archived });
      toast.info(c.archived ? '다시 보이게 했어요' : `기록 ${used}건이 있어 숨김 처리했어요`);
    } else if (confirm(`'${c.name}' 항목을 삭제할까요?`)) remove('category', [c.id]);
  };
  const move = (c: Category, dir: -1 | 1) => {
    const i = cats.indexOf(c), j = i + dir;
    if (j < 0 || j >= cats.length) return;
    const reordered = cats.slice();
    [reordered[i], reordered[j]] = [reordered[j], reordered[i]];
    upsert('category', reordered.map((x, k) => ({ ...x, order: k })));
  };

  return (
    <Card>
      <CardHeader><CardTitle>항목 관리</CardTitle>
        <Select value={group} onChange={(e) => setGroup(e.target.value as CategoryGroup)} className="h-9 w-32 text-xs">
          {(['income', 'fixed', 'variable'] as const).map((g) => <option key={g} value={g}>{GROUP_LABEL[g]}</option>)}
        </Select>
      </CardHeader>
      <CardContent>
        <div className="mb-3 flex gap-2">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="새 항목 이름" onKeyDown={(e) => e.key === 'Enter' && add()} />
          <Button onClick={add} size="icon" aria-label="추가"><Plus /></Button>
        </div>
        <ul className="max-h-[420px] space-y-1 overflow-y-auto pr-1">
          {cats.map((c, i) => (
            <li key={c.id} className={cn('flex items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-muted/60', c.archived && 'opacity-50')}>
              <input type="color" value={c.color} onChange={(e) => update(c, { color: e.target.value })} className="size-7 shrink-0 cursor-pointer rounded-lg border-0 bg-transparent p-0" aria-label="색상" />
              <span className="flex-1 truncate text-sm font-semibold">{c.name} {c.archived && <Badge>숨김</Badge>}</span>
              <button className="px-1 text-muted-foreground disabled:opacity-20" disabled={i === 0} onClick={() => move(c, -1)} aria-label="위로">▲</button>
              <button className="px-1 text-muted-foreground disabled:opacity-20" disabled={i === cats.length - 1} onClick={() => move(c, 1)} aria-label="아래로">▼</button>
              <button className="rounded-md p-1.5 text-muted-foreground hover:text-destructive" onClick={() => del(c)} aria-label="삭제"><Trash2 className="size-4" /></button>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

/* ---------------- 계정 ---------------- */
function Account() {
  const session = useStore((s) => s.session)!;
  const logout = useStore((s) => s.logout);
  const [open, setOpen] = useState<null | 'pw' | 'delete'>(null);
  const [a, setA] = useState(''), [b, setB] = useState(''), [c, setC] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      if (open === 'pw') {
        if (b !== c) throw new AuthError('새 비밀번호 확인이 일치하지 않아요.');
        await changePassword(session.userId, a, b);
        toast.success('비밀번호를 바꿨어요');
      } else {
        await flush();
        await deleteAccount(session.userId, a);
        logout();
        toast.success('계정과 데이터를 삭제했어요');
      }
      setOpen(null);
    } catch (e) {
      toast.error(e instanceof AuthError ? e.message : '실패했어요');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card>
      <CardHeader><CardTitle>계정</CardTitle><Badge>@{session.username}</Badge></CardHeader>
      <CardContent className="grid grid-cols-2 gap-2">
        <Button variant="outline" onClick={() => { setOpen('pw'); setA(''); setB(''); setC(''); }}><KeyRound /> 비밀번호 변경</Button>
        <Button variant="outline" className="text-destructive" onClick={() => { setOpen('delete'); setA(''); }}><UserX /> 계정 삭제</Button>
      </CardContent>
      <Sheet open={!!open} onOpenChange={(o) => !o && setOpen(null)} title={open === 'pw' ? '비밀번호 변경' : '계정 삭제'}
        description={open === 'delete' ? '이 기기에 저장된 이 계정의 모든 기록이 영구 삭제돼요.' : undefined}
        footer={<Button className="flex-1" size="lg" variant={open === 'delete' ? 'destructive' : 'default'} onClick={run} disabled={busy}>{busy && <Loader2 className="animate-spin" />}{open === 'pw' ? '변경' : '삭제'}</Button>}>
        <div className="space-y-3">
          <div><Label>{open === 'pw' ? '현재 비밀번호' : '비밀번호 확인'}</Label><Input type="password" value={a} onChange={(e) => setA(e.target.value)} autoComplete="current-password" /></div>
          {open === 'pw' && <>
            <div><Label>새 비밀번호</Label><Input type="password" value={b} onChange={(e) => setB(e.target.value)} autoComplete="new-password" placeholder="8자 이상, 문자+숫자" /></div>
            <div><Label>새 비밀번호 확인</Label><Input type="password" value={c} onChange={(e) => setC(e.target.value)} autoComplete="new-password" /></div>
          </>}
        </div>
      </Sheet>
    </Card>
  );
}

/* ---------------- 기기 간 동기화 ---------------- */
function SyncCard() {
  const session = useStore((s) => s.session);
  const st = useSyncStatus();
  const [busy, setBusy] = useState(false);
  const [enabled, setEnabled] = useState(() => (session ? getMeta(session.userId).enabled : false));
  if (!session) return null;
  const meta = getMeta(session.userId);
  const lastAt = st.lastSyncAt ?? meta.lastSyncAt;
  const errText = (e: unknown) => (e instanceof Error ? e.message : '동기화에 실패했어요.');

  const turnOn = async () => {
    setBusy(true);
    try {
      await enableSync(session);
      setEnabled(true);
      await sync();
      toast.success('기기 간 동기화를 켰어요');
    } catch (e) {
      toast.error(errText(e));
    } finally {
      setBusy(false);
    }
  };
  const turnOff = () => {
    disableSync(session.userId);
    setEnabled(false);
    useSyncStatus.getState().set({ state: 'off' });
    toast.success('이 기기의 동기화를 껐어요. 서버의 데이터는 그대로 있어요.');
  };
  const syncNow = async () => {
    setBusy(true);
    await sync();
    setBusy(false);
  };

  const label = !syncConfigured()
    ? '서버 주소가 설정되지 않았어요.'
    : !enabled
      ? '꺼짐 · 이 기기의 기록은 아직 서버에 올라가지 않아요.'
      : st.state === 'syncing'
        ? '동기화 중…'
        : st.state === 'error'
          ? `동기화 실패: ${st.error ?? ''}`
          : lastAt
            ? `마지막 동기화 ${new Date(lastAt).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}`
            : '아직 동기화하지 않았어요.';

  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2">{enabled ? <Cloud className="size-4 text-primary" /> : <CloudOff className="size-4 text-muted-foreground" />}기기 간 동기화</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground">PC와 휴대폰에서 같은 아이디로 로그인하면 기록이 맞춰져요. 서버에는 암호화된 내용만 저장돼요.</p>
        <p className={cn('rounded-lg bg-muted/60 px-3 py-2 text-sm', st.state === 'error' && 'text-destructive')}>{label}</p>
        {syncConfigured() && (
          <div className="flex flex-wrap gap-2">
            {enabled ? (
              <>
                <Button variant="outline" onClick={syncNow} disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <RefreshCw />} 지금 동기화</Button>
                <Button variant="ghost" onClick={turnOff} disabled={busy}>이 기기 동기화 끄기</Button>
              </>
            ) : (
              <Button onClick={turnOn} disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <Cloud />} 동기화 켜기</Button>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
