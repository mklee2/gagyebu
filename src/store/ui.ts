import { create } from 'zustand';
import { today, weekStart, ymOf, type ISODate, type YM } from '@/lib/date';

export const useUI = create<{ month: YM; week: ISODate; setMonth(m: YM): void; setWeek(w: ISODate): void }>((set) => ({
  month: ymOf(today()),
  week: weekStart(today()),
  setMonth: (month) => set({ month }),
  setWeek: (week) => set({ week }),
}));
