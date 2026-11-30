import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Transaction } from './types';

/**
 * İlk sürüm (tek ekranlı "Bırakın Küçük Kalsın") verileri '@tasarruf_data' anahtarında
 * şu biçimde saklıyordu:
 *   { transactions: [{ id, name, amount, type: 'SAVED'|'SPENT', necessity: 'keyfi'|'zorunlu', date: ISO }],
 *     totalSpent, totalSaved, isDarkMode }
 * Aynı paket adıyla (com.sefa.kucukisler) güncelleme yapıldığında bu kayıtlar kaybolmasın diye
 * bir kez yeni biçime çevrilir. Eski anahtar silinmez (geri dönüş güvenliği).
 */
export const LEGACY_KEY = '@tasarruf_data';

export interface LegacyImport {
  transactions: Transaction[];
  isDarkMode: boolean | null;
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}

export function convertLegacy(raw: unknown): LegacyImport {
  const out: LegacyImport = { transactions: [], isDarkMode: null };
  if (!isObj(raw)) return out;
  if (typeof raw.isDarkMode === 'boolean') out.isDarkMode = raw.isDarkMode;
  const list = Array.isArray(raw.transactions) ? raw.transactions : [];
  for (const t of list) {
    if (!isObj(t)) continue;
    const amount = typeof t.amount === 'number' ? t.amount : Number(t.amount);
    const created = typeof t.date === 'string' ? Date.parse(t.date) : NaN;
    if (!Number.isFinite(amount) || amount <= 0 || !Number.isFinite(created)) continue;
    const saved = t.type === 'SAVED';
    out.transactions.push({
      id: `legacy-${String(t.id ?? created)}`,
      title: typeof t.name === 'string' && t.name.trim() ? t.name.trim() : 'Kayıt',
      amount: Math.round(amount * 100) / 100,
      kind: saved ? 'saving' : 'expense',
      nature: t.necessity === 'zorunlu' ? 'need' : 'want',
      categoryId: 'other',
      createdAt: created,
    });
  }
  return out;
}

export async function readLegacy(): Promise<LegacyImport | null> {
  try {
    const s = await AsyncStorage.getItem(LEGACY_KEY);
    if (!s) return null;
    return convertLegacy(JSON.parse(s));
  } catch {
    return null;
  }
}
