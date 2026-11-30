/** Bir kaydın türü: harcama, vazgeçilen harcama (tasarruf) ya da gelir. */
export type TxKind = 'expense' | 'saving' | 'income';

/** Harcama/tasarruf için doğası: keyfi (istek) ya da zorunlu (ihtiyaç). Gelirde yoktur. */
export type TxNature = 'want' | 'need';

export interface Transaction {
  id: string;
  title: string;
  /** Her zaman pozitif, TL cinsinden (kuruş için ondalıklı olabilir). */
  amount: number;
  kind: TxKind;
  /** expense ve saving için dolu, income için null. */
  nature: TxNature | null;
  /** lib/categories.ts içindeki bir kategori id'si. */
  categoryId: string;
  /** Epoch milisaniye. */
  createdAt: number;
  note?: string;
}

export type ThemeMode = 'system' | 'light' | 'dark';

export interface Settings {
  themeMode: ThemeMode;
  /** Aylık harcama limiti (TL). null = bütçe yok. */
  monthlyBudget: number | null;
  /** Eski tek ekranlı sürümün (@tasarruf_data) verileri bir kez içe alındı mı. */
  legacyImported?: boolean;
}

export type Period = 'week' | 'month' | 'year';
