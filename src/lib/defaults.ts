import type { Category, CategoryGroup } from './types';

const PALETTE = [
  '#6366f1', '#0ea5e9', '#14b8a6', '#22c55e', '#84cc16', '#eab308', '#f97316', '#ef4444',
  '#ec4899', '#a855f7', '#8b5cf6', '#06b6d4', '#10b981', '#f59e0b', '#e11d48', '#64748b',
];

export const DEFAULT_CATEGORY_NAMES: Record<CategoryGroup, string[]> = {
  income: ['남편 급여', '내 급여', '상여금', '부수입', '투자수입', '기타 수입'],
  fixed: ['정수기', '매트리스 SS', '비데', 'SK인터넷', '유튜브, 쿠팡', '모임비', '대출이자', '마통이자', '도시가스&관리비', '교육비', '용돈', '보험'],
  variable: ['식자재', '반찬', '외식', '간식/카페', '생활용품', '문화생활', '영양제', '병원', '약국', '차량관련 비용', '주유비', '교통비/주차비', '패션/미용', '경조사', '도서', '종교', '세금', '이사관련비용', '비상금'],
};

export const GROUP_LABEL: Record<CategoryGroup, string> = { income: '수입', fixed: '고정 지출', variable: '변동 지출' };

export function colorFor(i: number) {
  return PALETTE[i % PALETTE.length];
}

/** 카테고리 id는 이름 기반으로 결정적으로 만든다 (기기 간 백업 병합 시 일치). */
export function categoryId(group: CategoryGroup, name: string) {
  return `${group}:${name}`;
}

export function defaultCategories(): Category[] {
  const out: Category[] = [];
  let i = 0;
  (Object.keys(DEFAULT_CATEGORY_NAMES) as CategoryGroup[]).forEach((g) => {
    DEFAULT_CATEGORY_NAMES[g].forEach((name, order) => {
      out.push({ id: categoryId(g, name), name, group: g, order, color: colorFor(i++) });
    });
  });
  return out;
}

/** 월말정산 시트의 세부 항목 → 앱 카테고리 이름 */
export const MONTHLY_ALIAS: Record<string, string> = {
  '남편용돈(교통비포함)': '용돈',
  '아내용돈(교통비포함)': '용돈',
  '아이용돈': '용돈',
  '남편보험': '보험',
  '아내보험': '보험',
  '아이보험': '보험',
};
