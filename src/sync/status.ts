import { create } from 'zustand';

export type SyncState = 'off' | 'idle' | 'syncing' | 'error';

interface SyncStatus {
  state: SyncState;
  lastSyncAt?: number;
  error?: string;
  set(patch: Partial<Omit<SyncStatus, 'set'>>): void;
}

/** 설정 화면과 상단 표시에서 읽는 동기화 상태 */
export const useSyncStatus = create<SyncStatus>((set) => ({
  state: 'off',
  set: (patch) => set(patch),
}));
