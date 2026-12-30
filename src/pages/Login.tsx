import { useEffect, useState } from 'react';
import { Eye, EyeOff, Loader2, Lock, ShieldCheck, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { AuthError, LockedError, hasAnyUser, signIn, signUp, validatePassword, validateUsername, type Session } from '@/db/auth';
import { useStore } from '@/store/store';
import { pullAccount } from '@/sync/engine';
import { syncBeforeLogin } from '@/sync/controller';
import { syncConfigured } from '@/sync/api';

/**
 * 이 기기에 없는 아이디이거나, 다른 기기에서 비밀번호를 바꾼 뒤라면 동기화 서버에서 가져와 로그인한다.
 */
async function signInOrFetch(username: string, password: string, remember: boolean): Promise<Session> {
  try {
    return await signIn(username, password, remember);
  } catch (e) {
    if (!syncConfigured() || e instanceof LockedError || !(e instanceof AuthError)) throw e;
    try {
      await pullAccount(username, password);
    } catch {
      throw e; // 서버에서도 맞지 않으면 원래 오류를 보여준다
    }
    return signIn(username, password, remember);
  }
}

export default function LoginPage() {
  const login = useStore((s) => s.login);
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [username, setUsername] = useState('');
  const [name, setName] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [show, setShow] = useState(false);
  const [remember, setRemember] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    // 동기화 서버를 쓰는 앱이면 기존 계정으로 들어오는 경우가 많아 로그인 화면을 먼저 보여준다
    hasAnyUser().then((has) => { if (!has && !syncConfigured()) setMode('up'); });
    setUsername(localStorage.getItem('lastUser') ?? '');
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (mode === 'up') {
      const v = validateUsername(username) ?? validatePassword(pw);
      if (v) return setError(v);
      if (pw !== pw2) return setError('비밀번호 확인이 일치하지 않아요.');
    }
    setBusy(true);
    try {
      const s = mode === 'in' ? await signInOrFetch(username, pw, remember) : await signUp(username, pw, name);
      localStorage.setItem('lastUser', s.username);
      await syncBeforeLogin(s);
      await login(s);
      toast.success(`${s.displayName}님, 환영해요!`);
    } catch (err) {
      setError(err instanceof AuthError ? err.message : '오류가 발생했어요. 다시 시도해 주세요.');
      if (!(err instanceof AuthError)) console.error(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative grid min-h-dvh place-items-center overflow-hidden px-4 py-10">
      <div className="pointer-events-none absolute -top-40 left-1/2 size-[36rem] -translate-x-1/2 rounded-full bg-gradient-to-br from-indigo-400/30 via-violet-400/20 to-sky-300/20 blur-3xl" />
      <div className="relative w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="mb-4 grid size-16 place-items-center rounded-[1.4rem] bg-gradient-to-br from-indigo-500 to-violet-500 text-white shadow-xl shadow-indigo-500/30">
            <Wallet className="size-8" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight">우리집 가계부</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">주간 식단과 예산을 한 곳에서</p>
        </div>
        <form onSubmit={submit} className="space-y-4 rounded-3xl border border-border/60 bg-card/90 p-6 shadow-xl shadow-slate-900/5 backdrop-blur">
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
            {(['in', 'up'] as const).map((m) => (
              <button key={m} type="button" onClick={() => { setMode(m); setError(''); }}
                className={`rounded-lg py-2 text-sm font-bold transition ${mode === m ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground'}`}>
                {m === 'in' ? '로그인' : '회원가입'}
              </button>
            ))}
          </div>
          <div>
            <Label htmlFor="u">아이디</Label>
            <Input id="u" autoComplete="username" autoCapitalize="none" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="아이디" required />
          </div>
          {mode === 'up' && (
            <div>
              <Label htmlFor="n">이름 (선택)</Label>
              <Input id="n" value={name} onChange={(e) => setName(e.target.value)} placeholder="화면에 표시될 이름" />
            </div>
          )}
          <div>
            <Label htmlFor="p">비밀번호</Label>
            <div className="relative">
              <Input id="p" type={show ? 'text' : 'password'} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} value={pw} onChange={(e) => setPw(e.target.value)} placeholder={mode === 'up' ? '8자 이상, 문자+숫자' : '비밀번호'} required className="pr-11" />
              <button type="button" onClick={() => setShow(!show)} className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-muted-foreground" aria-label="비밀번호 보기">
                {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
          </div>
          {mode === 'up' && (
            <div>
              <Label htmlFor="p2">비밀번호 확인</Label>
              <Input id="p2" type={show ? 'text' : 'password'} autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} required />
            </div>
          )}
          {mode === 'in' && (
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="size-4 accent-primary" />
              이 기기에서 로그인 유지 (새로고침해도 다시 로그인하지 않아요)
            </label>
          )}
          {error && <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive">{error}</p>}
          <Button type="submit" size="lg" className="w-full" disabled={busy}>
            {busy ? <Loader2 className="animate-spin" /> : <Lock />} {mode === 'in' ? '로그인' : '가입하고 시작하기'}
          </Button>
          {mode === 'in' && syncConfigured() && (
            <p className="text-xs leading-relaxed text-muted-foreground">이 기기에 없는 계정이면 동기화 서버에서 가져와요. 처음이라면 회원가입을 눌러 주세요.</p>
          )}
          {mode === 'up' && (
            <p className="flex gap-2 rounded-xl bg-accent/60 p-3 text-xs leading-relaxed text-accent-foreground">
              <ShieldCheck className="mt-0.5 size-4 shrink-0" />
              데이터는 이 기기에만 저장되고 비밀번호로 암호화돼요. 비밀번호를 잊으면 복구할 수 없으니, 설정에서 백업 파일을 꼭 만들어 두세요.
            </p>
          )}
        </form>
      </div>
    </div>
  );
}
