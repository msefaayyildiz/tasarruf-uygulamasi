import { normalizeSymbol } from './market';
import type { InvestTransfer, Trade } from './types';

/**
 * Yedek (JSON) içindeki yatırım kayıtlarını doğrular.
 * Eski yedeklerde (version 1) bu alanlar yoktur; o durumda boş listeler döner.
 * Biçimi bozuk bir kayıt varsa null döner (yarım içe aktarma yapılmaz).
 */
export function parseInvestmentBackup(raw: string): { transfers: InvestTransfer[]; trades: Trade[] } | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null) return null;
  const obj = parsed as Record<string, unknown>;
  const transfers: InvestTransfer[] = [];
  const trades: Trade[] = [];

  const rawTransfers = obj.transfers ?? [];
  const rawTrades = obj.trades ?? [];
  if (!Array.isArray(rawTransfers) || !Array.isArray(rawTrades)) return null;

  for (const it of rawTransfers) {
    if (typeof it !== 'object' || it === null) return null;
    const x = it as Record<string, unknown>;
    if (typeof x.id !== 'string' || !x.id) return null;
    if (x.direction !== 'in' && x.direction !== 'out') return null;
    if (typeof x.amount !== 'number' || !(x.amount > 0)) return null;
    if (typeof x.createdAt !== 'number' || !Number.isFinite(x.createdAt)) return null;
    transfers.push({ id: x.id, direction: x.direction, amount: x.amount, createdAt: x.createdAt });
  }
  for (const it of rawTrades) {
    if (typeof it !== 'object' || it === null) return null;
    const t = it as Record<string, unknown>;
    if (typeof t.id !== 'string' || !t.id) return null;
    if (typeof t.symbol !== 'string' || !normalizeSymbol(t.symbol)) return null;
    if (t.side !== 'buy' && t.side !== 'sell') return null;
    if (typeof t.lots !== 'number' || !Number.isInteger(t.lots) || t.lots <= 0) return null;
    if (typeof t.price !== 'number' || !(t.price > 0)) return null;
    if (typeof t.createdAt !== 'number' || !Number.isFinite(t.createdAt)) return null;
    trades.push({
      id: t.id,
      symbol: normalizeSymbol(t.symbol),
      side: t.side,
      lots: t.lots,
      price: t.price,
      createdAt: t.createdAt,
    });
  }
  return { transfers, trades };
}

/** İki listeyi id'ye göre birleştirir; mevcut kayıt öncelikli. */
export function mergeById<T extends { id: string }>(current: T[], incoming: T[]): T[] {
  const map = new Map<string, T>();
  for (const x of current) map.set(x.id, x);
  for (const x of incoming) if (!map.has(x.id)) map.set(x.id, x);
  return [...map.values()];
}
