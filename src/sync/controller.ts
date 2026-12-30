import { useStore } from '@/store/store';
import { loadAll } from '@/db/repo';
import type { Session } from '@/db/auth';
import { getMeta, runSync } from './engine';
import { syncConfigured } from './api';
import { useSyncStatus } from './status';

const DEBOUNCE_MS = 1500;
const INTERVAL_MS = 60_000;

let timer: ReturnType<typeof setTimeout> | undefined;
let inFlight: Promise<void> | null = null;
let started = false;

/** 앱 시작 시 한 번: 자동 동기화 연결 */
export function initSync() {
  if (started) return;
  started = true;
  // 항목을 바꿀 때마다 잠깐 뒤에 보낸다 (내용 변경 후 DEBOUNCE_MS 동안 추가 변경이 없으면 실행)
  useStore.subscribe((s, p) => {
    if (s.session && s.data !== p.data) schedule();
  });
  setInterval(() => void sync(), INTERVAL_MS);
  window.addEventListener('focus', () => void sync());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void sync();
  });
}

function schedule() {
  if (!useStore.getState().session) return;
  clearTimeout(timer);
  timer = setTimeout(() => void sync(), DEBOUNCE_MS);
}

/** 지금 동기화. 이미 진행 중이면 그 결과를 기다린다. */
export function sync(): Promise<void> {
  if (!inFlight) inFlight = doSync().finally(() => { inFlight = null; });
  return inFlight;
}

async function doSync(): Promise<void> {
  const s = useStore.getState().session;
  if (!s || !syncConfigured() || !getMeta(s.userId).enabled) return;
  useSyncStatus.getState().set({ state: 'syncing', error: undefined });
  try {
    const applied = await runSync(s);
    if (applied > 0) useStore.setState({ data: await loadAll(s) });
    useSyncStatus.getState().set({ state: 'idle', lastSyncAt: Date.now() });
  } catch (e) {
    console.error(e);
    useSyncStatus.getState().set({ state: 'error', error: e instanceof Error ? e.message : '동기화에 실패했어요.' });
  }
}

/** 로그인 직전: 서버의 최신 기록을 먼저 받아 두어 기본 항목이 덮어쓰지 않게 한다 */
export async function syncBeforeLogin(s: Session): Promise<void> {
  if (!syncConfigured() || !getMeta(s.userId).enabled) return;
  try {
    await runSync(s);
    useSyncStatus.getState().set({ state: 'idle', lastSyncAt: Date.now() });
  } catch (e) {
    console.error(e);
    useSyncStatus.getState().set({ state: 'error', error: e instanceof Error ? e.message : '동기화에 실패했어요.' });
  }
}
