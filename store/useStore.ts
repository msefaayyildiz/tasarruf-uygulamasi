import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { readLegacy } from '@/lib/legacy';
import { formatTL } from '@/lib/format';
import { fetchQuotes, normalizeSymbol } from '@/lib/market';
import { ledgerError, mainBalance, positions, priceAt, transferUsage } from '@/lib/portfolio';
import { makeSampleData } from '@/lib/sample';
import type { InvestTransfer, Quote, Settings, Trade, Transaction } from '@/lib/types';

export type NewTransaction = Omit<Transaction, 'id' | 'createdAt'> & { createdAt?: number };

/** Kural ihlalinde işlem yapılmaz, kullanıcıya gösterilecek hata döner. */
export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

interface State {
  transactions: Transaction[];
  settings: Settings;
  hydrated: boolean;

  addTransaction: (tx: NewTransaction) => Transaction;
  updateTransaction: (id: string, patch: Partial<Omit<Transaction, 'id'>>) => void;
  removeTransaction: (id: string) => Transaction | undefined;
  /** Silineni geri almak için. */
  restoreTransaction: (tx: Transaction) => void;
  replaceAll: (txs: Transaction[]) => void;
  clearAll: () => void;
  loadSampleData: () => void;
  setSettings: (patch: Partial<Settings>) => void;

  // ---- Yatırım (gerçek para hareketi yoktur; kullanıcının kayıtlarıdır)
  transfers: InvestTransfer[];
  trades: Trade[];
  /** Sembol -> son çekilen fiyat (çevrimdışı da gösterilebilsin diye saklanır) */
  quotes: Record<string, Quote>;
  quotesLoading: boolean;
  /** Ana bakiyeden yatırıma (in) ya da yatırımdan ana bakiyeye (out) aktarım. */
  addTransfer: (direction: InvestTransfer['direction'], amount: number, createdAt?: number) => Result<InvestTransfer>;
  removeTransfer: (id: string) => Result<InvestTransfer>;
  addTrade: (input: Omit<Trade, 'id' | 'createdAt'> & { createdAt?: number }) => Result<Trade>;
  removeTrade: (id: string) => Result<Trade>;
  /** Kayıtlı bir aktarımın tutarını düzeltir (tarih ve yön değişmez). */
  updateTransfer: (id: string, amount: number) => Result<InvestTransfer>;
  /** Kayıtlı bir alım/satımın lot ve fiyatını düzeltir (hisse, yön ve tarih değişmez). */
  updateTrade: (id: string, patch: { lots: number; price: number }) => Result<Trade>;
  upsertQuotes: (quotes: Quote[]) => void;
  /** Verilen (yoksa portföydeki tüm) sembollerin fiyatını yeniler; başarısız olanları döndürür. */
  refreshQuotes: (symbols?: string[]) => Promise<{ symbol: string; error: string }[]>;
  replaceInvestments: (transfers: InvestTransfer[], trades: Trade[]) => void;
}

/** Alım/satım fiyatının kayıtlı piyasa fiyatından en fazla sapabileceği oran. */
const MAX_PRICE_DEVIATION = 0.25;

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

/** En yeni kayıt en başta olacak şekilde sıralar. */
const sortDesc = (txs: Transaction[]) => [...txs].sort((a, b) => b.createdAt - a.createdAt);

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      transactions: [],
      settings: { themeMode: 'dark', monthlyBudget: null },
      hydrated: false,

      addTransaction: (input) => {
        const tx: Transaction = {
          ...input,
          title: input.title.trim(),
          id: newId(),
          createdAt: input.createdAt ?? Date.now(),
          nature: input.kind === 'income' ? null : input.nature,
        };
        set({ transactions: sortDesc([tx, ...get().transactions]) });
        return tx;
      },

      updateTransaction: (id, patch) =>
        set({
          transactions: sortDesc(
            get().transactions.map((t) => {
              if (t.id !== id) return t;
              const next = { ...t, ...patch };
              if (next.kind === 'income') next.nature = null;
              else if (next.nature === null) next.nature = 'want';
              return next;
            }),
          ),
        }),

      removeTransaction: (id) => {
        const tx = get().transactions.find((t) => t.id === id);
        set({ transactions: get().transactions.filter((t) => t.id !== id) });
        return tx;
      },

      restoreTransaction: (tx) => set({ transactions: sortDesc([tx, ...get().transactions.filter((t) => t.id !== tx.id)]) }),

      replaceAll: (txs) => set({ transactions: sortDesc(txs) }),

      clearAll: () => set({ transactions: [], transfers: [], trades: [], quotes: {} }),

      // Örnek kayıtların id'leri sabit; ikinci yüklemede kopya oluşmasın diye eskileri değiştirir.
      loadSampleData: () => {
        const sample = makeSampleData();
        const ids = new Set(sample.map((t) => t.id));
        set({ transactions: sortDesc([...sample, ...get().transactions.filter((t) => !ids.has(t.id))]) });
      },

      setSettings: (patch) => set({ settings: { ...get().settings, ...patch } }),

      transfers: [],
      trades: [],
      quotes: {},
      quotesLoading: false,

      addTransfer: (direction, amount, createdAt) => {
        const value = Math.round(amount * 100) / 100;
        if (!(value > 0)) return { ok: false, error: 'Tutar sıfırdan büyük olmalı.' };
        const { transactions, transfers, trades } = get();
        if (direction === 'in') {
          const available = mainBalance(transactions, transfers);
          if (value > available + 0.005) {
            return { ok: false, error: 'Ana bakiyen bu aktarım için yetersiz.' };
          }
        }
        const x: InvestTransfer = { id: newId(), direction, amount: value, createdAt: createdAt ?? Date.now() };
        const err = ledgerError([...transfers, x], trades);
        if (err) return { ok: false, error: err };
        set({ transfers: [x, ...transfers].sort((a, b) => b.createdAt - a.createdAt) });
        return { ok: true, value: x };
      },

      removeTransfer: (id) => {
        const { transfers, trades } = get();
        const x = transfers.find((t) => t.id === id);
        if (!x) return { ok: false, error: 'Kayıt bulunamadı.' };
        if (x.direction === 'in') {
          const usedAmount = transferUsage(transfers, trades).get(id) ?? 0;
          if (usedAmount > 0.005) {
            return {
              ok: false,
              error: `Bu aktarımın ${formatTL(usedAmount)} kadarı hisse alımında ya da para çekmede kullanıldı. Önce o işlemleri silmelisin.`,
            };
          }
        }
        const rest = transfers.filter((t) => t.id !== id);
        const err = ledgerError(rest, trades);
        if (err) return { ok: false, error: `Bu aktarım silinemez: sonraki işlemler bu paraya dayanıyor. ${err}` };
        set({ transfers: rest });
        return { ok: true, value: x };
      },

      addTrade: (input) => {
        const symbol = normalizeSymbol(input.symbol);
        const lots = input.lots;
        const price = Math.round(input.price * 100) / 100;
        if (!symbol) return { ok: false, error: 'Hisse kodu gerekli.' };
        if (!Number.isInteger(lots) || lots <= 0) return { ok: false, error: 'Lot sayısı pozitif bir tam sayı olmalı.' };
        if (!(price > 0)) return { ok: false, error: 'Fiyat sıfırdan büyük olmalı.' };
        const { transfers, trades, quotes } = get();
        // Gerçekçi olmayan fiyatla kayıt yapılmasın: piyasa fiyatından en fazla %25 sapma (BİST günlük limiti ±%10).
        const market = quotes[symbol]?.price;
        if (market && Math.abs(price - market) / market > MAX_PRICE_DEVIATION) {
          return { ok: false, error: `Fiyat güncel piyasa fiyatından (${formatTL(market)}) çok farklı.` };
        }
        if (input.side === 'sell') {
          const held = positions(trades).get(symbol)?.lots ?? 0;
          if (lots > held) return { ok: false, error: `Elinde ${held} lot ${symbol} var; daha fazlası satılamaz.` };
        }
        const t: Trade = { id: newId(), symbol, side: input.side, lots, price, createdAt: input.createdAt ?? Date.now() };
        const err = ledgerError(transfers, [...trades, t]);
        if (err) return { ok: false, error: err };
        set({ trades: [t, ...trades].sort((a, b) => b.createdAt - a.createdAt) });
        return { ok: true, value: t };
      },

      removeTrade: (id) => {
        const { transfers, trades } = get();
        const t = trades.find((x) => x.id === id);
        if (!t) return { ok: false, error: 'Kayıt bulunamadı.' };
        const rest = trades.filter((x) => x.id !== id);
        const err = ledgerError(transfers, rest);
        if (err) return { ok: false, error: `Bu işlem silinemez: sonraki işlemler buna dayanıyor. ${err}` };
        set({ trades: rest });
        return { ok: true, value: t };
      },

      updateTransfer: (id, amount) => {
        const value = Math.round(amount * 100) / 100;
        if (!(value > 0)) return { ok: false, error: 'Tutar sıfırdan büyük olmalı.' };
        const { transactions, transfers, trades } = get();
        const old = transfers.find((x) => x.id === id);
        if (!old) return { ok: false, error: 'Kayıt bulunamadı.' };
        const updated: InvestTransfer = { ...old, amount: value };
        const next = transfers.map((x) => (x.id === id ? updated : x));
        if (old.direction === 'in' && value > old.amount) {
          // Artış ana bakiyeden karşılanmalı.
          const available = mainBalance(transactions, transfers);
          if (value - old.amount > available + 0.005) {
            return { ok: false, error: `Ana bakiyen yetersiz: en fazla ${formatTL(old.amount + Math.max(0, available))} olabilir.` };
          }
        }
        const err = ledgerError(next, trades);
        if (err) return { ok: false, error: `Bu düzeltme sonraki işlemlerle çelişiyor. ${err}` };
        set({ transfers: next });
        return { ok: true, value: updated };
      },

      updateTrade: (id, patch) => {
        const { transfers, trades, quotes } = get();
        const old = trades.find((t) => t.id === id);
        if (!old) return { ok: false, error: 'Kayıt bulunamadı.' };
        const lots = patch.lots;
        const price = Math.round(patch.price * 100) / 100;
        if (!Number.isInteger(lots) || lots <= 0) return { ok: false, error: 'Lot sayısı pozitif bir tam sayı olmalı.' };
        if (!(price > 0)) return { ok: false, error: 'Fiyat sıfırdan büyük olmalı.' };
        // Referans: işlem gününün kapanışı (yoksa güncel fiyat). Gerçek dışı fiyat girilemez.
        const q = quotes[old.symbol];
        const ref = priceAt(q, old.createdAt) ?? q?.price;
        if (ref && Math.abs(price - ref) / ref > MAX_PRICE_DEVIATION) {
          return { ok: false, error: `Fiyat, işlem günündeki piyasa fiyatından (${formatTL(ref)}) çok farklı.` };
        }
        const updated: Trade = { ...old, lots, price };
        const next = trades.map((t) => (t.id === id ? updated : t));
        const err = ledgerError(transfers, next);
        if (err) return { ok: false, error: `Bu düzeltme sonraki işlemlerle çelişiyor. ${err}` };
        set({ trades: next });
        return { ok: true, value: updated };
      },

      upsertQuotes: (quotes) => {
        if (quotes.length === 0) return;
        const next = { ...get().quotes };
        for (const q of quotes) next[q.symbol] = q;
        set({ quotes: next });
      },

      refreshQuotes: async (symbols) => {
        const list = symbols ?? [...new Set(get().trades.map((t) => t.symbol))];
        if (list.length === 0) return [];
        set({ quotesLoading: true });
        try {
          const { quotes, failed } = await fetchQuotes(list);
          get().upsertQuotes(quotes);
          return failed;
        } finally {
          set({ quotesLoading: false });
        }
      },

      replaceInvestments: (transfers, trades) =>
        set({
          transfers: [...transfers].sort((a, b) => b.createdAt - a.createdAt),
          trades: [...trades].sort((a, b) => b.createdAt - a.createdAt),
        }),
    }),
    {
      name: 'kucuk-isler-v1',
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({
        transactions: s.transactions,
        settings: s.settings,
        transfers: s.transfers,
        trades: s.trades,
        quotes: s.quotes,
      }),
      onRehydrateStorage: () => () => {
        importLegacyOnce().finally(() => useStore.setState({ hydrated: true }));
      },
    },
  ),
);

/** İlk sürümün verilerini (varsa) bir kez içe alır; kopya oluşturmaz. */
async function importLegacyOnce() {
  // Web'de sunucu tarafı render sırasında (Node) depolama yoktur; orada hiçbir şey yapma.
  if (Platform.OS === 'web' && typeof window === 'undefined') return;
  try {
    await importLegacy();
  } catch {
    // Eski veri okunamazsa uygulama açılmaya devam etmeli.
  }
}

async function importLegacy() {
  const { settings, transactions } = useStore.getState();
  if (settings.legacyImported) return;
  const legacy = await readLegacy();
  const patch: Partial<Settings> = { legacyImported: true };
  if (legacy) {
    const ids = new Set(transactions.map((t) => t.id));
    const fresh = legacy.transactions.filter((t) => !ids.has(t.id));
    if (fresh.length) useStore.setState({ transactions: sortDesc([...fresh, ...transactions]) });
    if (legacy.isDarkMode !== null && transactions.length === 0) patch.themeMode = legacy.isDarkMode ? 'dark' : 'light';
  }
  useStore.setState({ settings: { ...useStore.getState().settings, ...patch } });
}

/** Son işlemler ve İşlemler listeleri bu kadar eski kayıtları göstermez (kayıtların kendisi silinmez). */
export const ACTIVITY_WINDOW_MS = 30 * 86_400_000;

