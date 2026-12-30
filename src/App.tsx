import { lazy, Suspense, useEffect } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Toaster, toast } from 'sonner';
import { useStore, flush } from '@/store/store';
import { Layout } from '@/components/Layout';
import LoginPage from '@/pages/Login';
import { initSync } from '@/sync/controller';
const DashboardPage = lazy(() => import('@/pages/Dashboard'));
const WeekPage = lazy(() => import('@/pages/Week'));
const TxnsPage = lazy(() => import('@/pages/Transactions'));
const MonthlyPage = lazy(() => import('@/pages/Monthly'));
const StatsPage = lazy(() => import('@/pages/Stats'));
const SettingsPage = lazy(() => import('@/pages/Settings'));
import { Wallet } from 'lucide-react';

const IDLE_MS = 15 * 60 * 1000;

function useAutoLock() {
  const session = useStore((s) => s.session);
  const logout = useStore((s) => s.logout);
  useEffect(() => {
    if (!session) return;
    let t: ReturnType<typeof setTimeout>;
    const reset = () => {
      clearTimeout(t);
      t = setTimeout(async () => {
        await flush();
        logout();
        toast.info('오랫동안 사용하지 않아 자동으로 잠겼어요.');
      }, IDLE_MS);
    };
    const ev = ['pointerdown', 'keydown', 'scroll', 'visibilitychange'];
    ev.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    reset();
    return () => {
      clearTimeout(t);
      ev.forEach((e) => window.removeEventListener(e, reset));
    };
  }, [session, logout]);
}

export default function App() {
  const session = useStore((s) => s.session);
  const loading = useStore((s) => s.loading);
  useAutoLock();
  useEffect(() => initSync(), []);
  return (
    <>
      <Toaster position="top-center" richColors closeButton />
      {!session ? (
        <LoginPage />
      ) : loading ? (
        <div className="grid min-h-dvh place-items-center">
          <div className="flex flex-col items-center gap-3 text-muted-foreground">
            <Wallet className="size-10 animate-pulse text-primary" />
            <p className="text-sm">데이터를 안전하게 여는 중…</p>
          </div>
        </div>
      ) : (
        <HashRouter>
          <Suspense fallback={null}>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<DashboardPage />} />
              <Route path="week" element={<WeekPage />} />
              <Route path="txns" element={<TxnsPage />} />
              <Route path="monthly" element={<MonthlyPage />} />
              <Route path="stats" element={<StatsPage />} />
              <Route path="settings" element={<SettingsPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
          </Suspense>
        </HashRouter>
      )}
    </>
  );
}
