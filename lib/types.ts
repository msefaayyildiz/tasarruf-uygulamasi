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

// ------------------------------------------------------------------ Yatırım
// Uygulamada gerçek para hareketi yoktur; aşağıdakiler kullanıcının kendi kayıtlarıdır.

/** Ana bakiye ile yatırım hesabı arasında aktarım. in: ana bakiyeden yatırıma, out: yatırımdan ana bakiyeye. */
export interface InvestTransfer {
  id: string;
  direction: 'in' | 'out';
  amount: number;
  createdAt: number;
}

/** BİST hisse alım/satım kaydı. 1 lot = 1 pay. */
export interface Trade {
  id: string;
  /** Yahoo'daki ".IS" eki olmadan, ör. "THYAO" */
  symbol: string;
  side: 'buy' | 'sell';
  lots: number;
  /** Pay başına fiyat (TL) */
  price: number;
  createdAt: number;
}

export interface PricePoint {
  /** Epoch ms (gün kapanışı) */
  t: number;
  /** Kapanış fiyatı */
  c: number;
}

export interface Quote {
  symbol: string;
  name: string;
  price: number;
  /** Önceki günün kapanışı (günlük değişim için) */
  prevClose: number;
  /** Fiyatın piyasa zamanı (epoch ms) */
  marketTime: number;
  /** Verinin uygulamaya çekildiği an (epoch ms) */
  fetchedAt: number;
  /** Son 1 yılın günlük kapanışları, eskiden yeniye */
  history: PricePoint[];
  /** Verinin geldiği kaynak: ana kaynak (Yahoo) ya da yedek (TradingView + İş Yatırım) */
  source?: 'yahoo' | 'backup';
}
