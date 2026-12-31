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
  hidden?: boolean; // true면 이번 달 월말정산 표에서 숨긴 항목 (거래는 그대로)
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
  id: string; // 정산 피드백: `${ym}:${group}`, 예산 피드백: `${ym}:${group}:budget`
  month: YM;
  group: CategoryGroup;
  kind?: 'budget' | 'settle'; // 없으면 정산 피드백 (예전 데이터)
  text: string;
}

/** 월말 회고: 주차별 기록 한 줄 */
export interface WeekReview {
  week: number; // 1~5
  noSpend: number | null; // 무지출 데이 횟수
  diff: number | null; // 주간 예정산 차액 (플러스/마이너스)
  dining: number | null; // 외식·배달 횟수
}

/** 베스트·워스트 지출 */
export interface Highlight {
  title: string;
  amount: Won | null;
  text: string;
}

/** 월말 회고 (총평 · 주차별 기록 · 베스트·워스트 지출) */
export interface MonthReview {
  id: YM; // 월 단위로 하나
  month: YM;
  summary: string;
  weeks: WeekReview[];
  best: Highlight;
  worst: Highlight;
}

export interface UserData {
  categories: Category[];
  txns: Txn[];
  budgets: Budget[];
  plans: Plan[];
  meals: Meal[];
  events: DayEvent[];
  notes: MonthNote[];
  reviews: MonthReview[];
  weekHighlights: WeekHighlight[];
  roadmaps: Roadmap[];
  moneyPlans: MoneyPlan[];
  yearNotes: YearNote[];
}

/** 로드맵 단기(1년): 월별 수입 항목, 지출 합계, 실제 저축 */
export interface ShortRoadmap {
  /** 월별 기록은 'short-연도-월', 예전 저장분은 'short' */
  id: string;
  kind?: 'short';
  year: number;
  /** 작성한 달 (1~12). 예전 저장분에는 없다 */
  month?: number;
  incomes: { label: string; values: (number | null)[] }[]; // 12개월
  expenses: (number | null)[];
  actual: (number | null)[];
  events: string[];
  feedback: string;
}

/** 로드맵 중기(10년)·장기(30년): 연도별 연저축과 수익률로 자산을 쌓는다 */
export interface YearlyRoadmap {
  /** 월별 기록은 'mid-연도-월' / 'long-연도-월', 예전 저장분은 'mid' / 'long' */
  id: string;
  kind?: 'mid' | 'long';
  startYear: number;
  month?: number;
  /** 예전 저장분의 첫 해 나이 (지금은 연도별 입력을 우선 쓴다) */
  startAge?: number;
  startChildAge?: number;
  startAsset: number;
  /** age·childAge를 비우면 앞 연도 값에 +1 한 값으로 자동 계산된다 */
  /** 비운 수익률(null)은 앞 연도 값을 이어받고, 첫 해가 비면 5%를 쓴다 */
  years: { saving: number; rate: number | null; event: string; age?: number | null; childAge?: number | null }[];
  feedback: string;
}

/** 로드맵 월별 통합 피드백 (단기·중기·장기를 합친 한 칸). id는 'note-연도-월' */
export interface RoadmapNote {
  id: string;
  kind: 'note';
  year: number;
  month: number;
  text: string;
}

export type Roadmap = ShortRoadmap | YearlyRoadmap | RoadmapNote;

/** 머니플랜 행: 엑셀의 이벤트·세금·병원·자동차세 */
export type MoneyRowKey = 'event' | 'tax' | 'hospital' | 'car';
export interface MoneyCell {
  text: string;
  amount: number | null;
}
/** 머니플랜 한 해 (id는 'money-연도') */
export interface MoneyPlan {
  id: string;
  year: number;
  rows: Record<MoneyRowKey, MoneyCell[]>; // 각 12개월
  feedback: string;
}

/** 주간정산의 베스트·워스트 지출 (주 단위, id는 그 주의 일요일) */
export interface WeekHighlight {
  id: ISODate;
  best: Highlight;
  worst: Highlight;
}

export type Kind = 'category' | 'txn' | 'budget' | 'plan' | 'meal' | 'event' | 'note' | 'review' | 'weekHighlight' | 'roadmap' | 'moneyPlan' | 'yearNote';
export const KIND_KEY: Record<Kind, keyof UserData> = {
  category: 'categories',
  txn: 'txns',
  budget: 'budgets',
  plan: 'plans',
  meal: 'meals',
  event: 'events',
  note: 'notes',
  review: 'reviews',
  weekHighlight: 'weekHighlights',
  roadmap: 'roadmaps',
  moneyPlan: 'moneyPlans',
  yearNote: 'yearNotes',
};

export function uid(): string {
  return crypto.randomUUID();
}

/** 통계 화면의 연간 피드백과 AI 조언 (해마다 하나) */
export interface YearNote {
  id: string; // `year:${year}`
  kind: 'yearNote';
  year: number;
  feedback: string;
  advice: string;
}
