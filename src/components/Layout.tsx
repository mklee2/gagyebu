import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { BarChart3, CalendarDays, Home, ListOrdered, LogOut, Map as MapIcon, Plus, Receipt, Settings, Wallet } from 'lucide-react';
import { Suspense, useState } from 'react';
import { cn } from '@/lib/utils';
import { useStore, flush } from '@/store/store';
import { forgetRemembered } from '@/db/auth';
import { TxnEditor } from './TxnEditor';
import { Button } from './ui/button';

const NAV = [
  { to: '/', label: '홈', icon: Home, end: true },
  { to: '/week', label: '주간', icon: CalendarDays },
  { to: '/txns', label: '내역', icon: ListOrdered },
  { to: '/monthly', label: '월말정산', icon: Receipt },
  { to: '/roadmap', label: '로드맵', icon: MapIcon },
  { to: '/moneyplan', label: '머니플랜', icon: Wallet },
  { to: '/stats', label: '통계', icon: BarChart3 },
  { to: '/settings', label: '설정', icon: Settings },
];
const MOBILE_NAV = NAV.filter((n) => n.to !== '/stats');

export function Layout() {
  const session = useStore((s) => s.session)!;
  const logout = useStore((s) => s.logout);
  const [adding, setAdding] = useState(false);
  const loc = useLocation();
  return (
    <div className="min-h-dvh lg:pl-64">
      {/* PC 사이드바 */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-border/60 bg-card/80 px-4 py-6 backdrop-blur lg:flex">
        <div className="mb-8 flex items-center gap-2.5 px-2">
          <div className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-500 text-white shadow-md shadow-indigo-500/30"><Wallet className="size-5" /></div>
          <div>
            <p className="text-[15px] font-extrabold leading-tight">우리집 가계부</p>
            <p className="text-xs text-muted-foreground">{session.displayName}님</p>
          </div>
        </div>
        <Button className="mb-6 w-full" onClick={() => setAdding(true)}><Plus /> 기록하기</Button>
        <nav className="flex flex-1 flex-col gap-1">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end}
              className={({ isActive }) => cn('flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground', isActive && 'bg-accent text-accent-foreground hover:bg-accent')}>
              <Icon className="size-[18px]" /> {label}
            </NavLink>
          ))}
        </nav>
        <button onClick={async () => { await flush(); await forgetRemembered(); logout(); }} className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-muted-foreground hover:bg-muted">
          <LogOut className="size-[18px]" /> 로그아웃
        </button>
      </aside>

      <main key={loc.pathname} className="mx-auto w-full max-w-6xl px-4 pb-28 pt-[max(1rem,env(safe-area-inset-top))] animate-fade-in sm:px-6 lg:px-10 lg:pb-12 lg:pt-8">
        <Suspense fallback={<div className="h-64" />}><Outlet /></Suspense>
      </main>

      {/* 모바일 FAB + 하단 탭 */}
      <button onClick={() => setAdding(true)} aria-label="기록하기"
        className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] right-5 z-40 grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-500 text-white shadow-xl shadow-indigo-500/40 transition active:scale-95 lg:hidden">
        <Plus className="size-7" />
      </button>
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-border/60 bg-card/90 pb-safe backdrop-blur-lg lg:hidden">
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {MOBILE_NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end}
              className={({ isActive }) => cn('flex flex-col items-center gap-1 py-2.5 text-[11px] font-semibold text-muted-foreground', isActive && 'text-primary')}>
              <Icon className="size-[22px]" /> {label}
            </NavLink>
          ))}
        </div>
      </nav>
      <TxnEditor open={adding} onOpenChange={setAdding} />
    </div>
  );
}

export function PageHeader({ title, subtitle, right }: { title: string; subtitle?: string; right?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-[28px]">{title}</h1>
        {subtitle ? <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p> : null}
      </div>
      {right}
    </div>
  );
}
