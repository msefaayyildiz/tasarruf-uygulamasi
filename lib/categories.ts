import type { IconName } from '@/components/Icon';

import type { TxKind } from './types';

export interface Category {
  id: string;
  label: string;
  icon: IconName;
  /** İkon rozeti için vurgu rengi (her iki temada da okunur, doygunluğu düşük). */
  color: string;
  /** Bu kategori hangi kayıt türlerinde seçilebilir. */
  kinds: TxKind[];
}

const SPEND: TxKind[] = ['expense', 'saving'];

export const CATEGORIES: Category[] = [
  { id: 'food', label: 'Yeme & İçme', icon: 'food', color: '#E8835A', kinds: SPEND },
  { id: 'coffee', label: 'Kahve', icon: 'coffee', color: '#B08968', kinds: SPEND },
  { id: 'market', label: 'Market', icon: 'market', color: '#7FB069', kinds: SPEND },
  { id: 'transport', label: 'Ulaşım', icon: 'transport', color: '#4EA8DE', kinds: SPEND },
  { id: 'shopping', label: 'Alışveriş', icon: 'shopping', color: '#D77FA1', kinds: SPEND },
  { id: 'fun', label: 'Eğlence', icon: 'fun', color: '#9B8AE6', kinds: SPEND },
  { id: 'bills', label: 'Faturalar', icon: 'bills', color: '#8A99AD', kinds: SPEND },
  { id: 'health', label: 'Sağlık', icon: 'health', color: '#45B7A8', kinds: SPEND },
  { id: 'education', label: 'Eğitim', icon: 'education', color: '#6C8AE4', kinds: SPEND },
  { id: 'other', label: 'Diğer', icon: 'other', color: '#9AA0A8', kinds: SPEND },
  { id: 'salary', label: 'Maaş', icon: 'salary', color: '#4C8DFF', kinds: ['income'] },
  { id: 'side', label: 'Ek Gelir', icon: 'side', color: '#3FB5A3', kinds: ['income'] },
  { id: 'gift', label: 'Hediye', icon: 'gift', color: '#D98BB0', kinds: ['income'] },
  { id: 'income_other', label: 'Diğer Gelir', icon: 'incomeOther', color: '#7C9CBF', kinds: ['income'] },
];

const BY_ID: Record<string, Category> = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));

export function getCategory(id: string): Category {
  return BY_ID[id] ?? BY_ID.other;
}

export function categoriesFor(kind: TxKind): Category[] {
  return CATEGORIES.filter((c) => c.kinds.includes(kind));
}

export function defaultCategoryFor(kind: TxKind): string {
  return kind === 'income' ? 'salary' : 'other';
}

/** Kayıt türlerinin kullanıcıya görünen adları. */
export const KIND_LABEL: Record<TxKind, string> = {
  expense: 'Harcama',
  saving: 'Vazgeçildi',
  income: 'Gelir',
};
