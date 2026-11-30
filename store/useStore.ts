import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { readLegacy } from '@/lib/legacy';
import { makeSampleData } from '@/lib/sample';
import type { Settings, Transaction } from '@/lib/types';

export type NewTransaction = Omit<Transaction, 'id' | 'createdAt'> & { createdAt?: number };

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
}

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

      clearAll: () => set({ transactions: [] }),

      // Örnek kayıtların id'leri sabit; ikinci yüklemede kopya oluşmasın diye eskileri değiştirir.
      loadSampleData: () => {
        const sample = makeSampleData();
        const ids = new Set(sample.map((t) => t.id));
        set({ transactions: sortDesc([...sample, ...get().transactions.filter((t) => !ids.has(t.id))]) });
      },

      setSettings: (patch) => set({ settings: { ...get().settings, ...patch } }),
    }),
    {
      name: 'kucuk-isler-v1',
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ transactions: s.transactions, settings: s.settings }),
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
