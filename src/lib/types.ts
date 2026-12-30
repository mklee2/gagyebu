import type { Won } from './money';
import type { ISODate, YM } from './date';

export type CategoryGroup = 'income' | 'fixed' | 'variable';

export interface Category {
  id: string;
  name: string;
  group: CategoryGroup;
  order: number;
  color: string;
  icon?: string;
  archived?: boolean;
}

export interface Txn {
  id: string;
  date: ISODate;
  categoryId: string;
  memo: string;
  amount: Won; // 항상 양수, 수입/지출 여부는 카테고리 그룹으로 판단
  source?: 'manual' | 'excel-weekly' | 'excel-monthly';
  createdAt: number;
}

export interface Budget {
  id: string; // `${ym}:${categoryId}`
  month: YM;
  categoryId: string;
  amount: Won;
}

/** 주간 예산(계획) */
export interface Plan {
  id: string;
  date: ISODate;
  memo: string;
  amount: Won;
}

export type MealSlot = 'breakfast' | 'lunch' | 'dinner';
export interface Meal {
  id: string; // `${date}:${slot}`
  date: ISODate;
  slot: MealSlot;
  text: string;
}

export interface DayEvent {
  id: string; // date
  date: ISODate;
  text: string;
}

/** 월말정산 섹션별 사용자 메모 (수입 / 고정 지출 / 변동 지출) */
export interface MonthNote {
  id: string; // `${ym}:${group}`
  month: YM;
  group: CategoryGroup;
  text: string;
}

export interface UserData {
  categories: Category[];
  txns: Txn[];
  budgets: Budget[];
  plans: Plan[];
  meals: Meal[];
  events: DayEvent[];
  notes: MonthNote[];
}

export type Kind = 'category' | 'txn' | 'budget' | 'plan' | 'meal' | 'event' | 'note';
export const KIND_KEY: Record<Kind, keyof UserData> = {
  category: 'categories',
  txn: 'txns',
  budget: 'budgets',
  plan: 'plans',
  meal: 'meals',
  event: 'events',
  note: 'notes',
};

export function uid(): string {
  return crypto.randomUUID();
}
