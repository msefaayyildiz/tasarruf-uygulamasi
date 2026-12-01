import type { InvestTransfer, Quote, Trade, Transaction } from './types';

/**
 * Yatırım hesapları. Saf fonksiyonlar; store ve ekranlar bunları kullanır.
 * Maliyet yöntemi: ağırlıklı ortalama maliyet (Türkiye'deki aracı kurumların gösterdiği yöntem).
 */

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Ana (harcanabilir) bakiye: gelir − harcama − yatırıma aktarılan + yatırımdan çekilen. */
export function mainBalance(transactions: Transaction[], transfers: InvestTransfer[]): number {
  let b = 0;
  for (const t of transactions) {
    if (t.kind === 'income') b += t.amount;
    else if (t.kind === 'expense') b -= t.amount;
  }
  for (const x of transfers) b += x.direction === 'in' ? -x.amount : x.amount;
  return round2(b);
}

/** Yatırım hesabındaki nakit: aktarılan − çekilen − alımlar + satışlar. `until` verilirse o ana kadar. */
export function investCash(transfers: InvestTransfer[], trades: Trade[], until = Infinity): number {
  let cash = 0;
  for (const x of transfers) if (x.createdAt <= until) cash += x.direction === 'in' ? x.amount : -x.amount;
  for (const t of trades) if (t.createdAt <= until) cash += (t.side === 'buy' ? -1 : 1) * t.lots * t.price;
  return round2(cash);
}

export interface Position {
  symbol: string;
  lots: number;
  /** Eldeki payların toplam maliyeti */
  cost: number;
  /** Pay başına ortalama maliyet */
  avgCost: number;
  /** Satışlardan gerçekleşen kâr/zarar */
  realized: number;
  firstBuyAt: number;
  lastTradeAt: number;
}

/** İşlemleri zaman sırasıyla işleyip sembol başına pozisyon çıkarır (lot 0 olanlar dahil). */
export function positions(trades: Trade[], until = Infinity): Map<string, Position> {
  const map = new Map<string, Position>();
  const sorted = [...trades].filter((t) => t.createdAt <= until).sort((a, b) => a.createdAt - b.createdAt);
  for (const t of sorted) {
    const p = map.get(t.symbol) ?? {
      symbol: t.symbol,
      lots: 0,
      cost: 0,
      avgCost: 0,
      realized: 0,
      firstBuyAt: t.createdAt,
      lastTradeAt: t.createdAt,
    };
    if (t.side === 'buy') {
      p.cost += t.lots * t.price;
      p.lots += t.lots;
    } else {
      const avg = p.lots > 0 ? p.cost / p.lots : 0;
      const qty = Math.min(t.lots, p.lots);
      p.realized += (t.price - avg) * qty;
      p.cost -= avg * qty;
      p.lots -= qty;
    }
    p.avgCost = p.lots > 0 ? p.cost / p.lots : 0;
    p.lastTradeAt = t.createdAt;
    map.set(t.symbol, p);
  }
  return map;
}

export interface Holding extends Position {
  name: string;
  /** Güncel fiyat (fiyat yoksa ortalama maliyet) */
  price: number;
  hasPrice: boolean;
  marketValue: number;
  /** Eldeki payların gerçekleşmemiş kârı */
  unrealized: number;
  /** unrealized / cost (0..) */
  returnPct: number;
  /** Bugünkü değişim (TL) */
  dayChange: number;
  dayChangePct: number;
}

/** Yerel saatle bugünün başlangıcı (00:00). */
export function startOfDay(ts: number): number {
  const d = new Date(ts);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/**
 * Bir hissenin bugünkü kâr/zararı (aracı kurum yöntemi):
 *   (şu anki değer + bugünkü satış gelirleri) − (gün başı lotların dünkü kapanıştan değeri + bugünkü alım maliyeti)
 * Böylece bugün alınan lotlar alış fiyatına, bugün satılanlar satış fiyatına göre ölçülür.
 * Fiyat yoksa 0. Dönen `base`, yüzde için payda (gün başı değer + bugünkü alımlar).
 */
export function dayPL(trades: Trade[], quote: Quote | undefined, symbol: string, now = Date.now()): { pl: number; base: number } {
  if (!quote) return { pl: 0, base: 0 };
  const dayStart = startOfDay(now);
  let lotsAtStart = 0;
  let lotsNow = 0;
  let buyCost = 0;
  let sellProceeds = 0;
  for (const t of trades) {
    if (t.symbol !== symbol || t.createdAt > now) continue;
    const signed = t.side === 'buy' ? t.lots : -t.lots;
    lotsNow += signed;
    if (t.createdAt < dayStart) lotsAtStart += signed;
    else if (t.side === 'buy') buyCost += t.lots * t.price;
    else sellProceeds += t.lots * t.price;
  }
  const base = lotsAtStart * quote.prevClose + buyCost;
  const pl = lotsNow * quote.price + sellProceeds - base;
  return { pl: round2(pl), base: round2(base) };
}

export function holdings(trades: Trade[], quotes: Record<string, Quote>, now = Date.now()): Holding[] {
  const out: Holding[] = [];
  for (const p of positions(trades).values()) {
    if (p.lots <= 0) continue;
    const q = quotes[p.symbol];
    const price = q?.price ?? p.avgCost;
    const marketValue = p.lots * price;
    const unrealized = marketValue - p.cost;
    const day = dayPL(trades, q, p.symbol, now);
    out.push({
      ...p,
      name: q?.name ?? p.symbol,
      price,
      hasPrice: !!q,
      marketValue: round2(marketValue),
      unrealized: round2(unrealized),
      returnPct: p.cost > 0 ? unrealized / p.cost : 0,
      dayChange: day.pl,
      dayChangePct: day.base > 0 ? day.pl / day.base : 0,
    });
  }
  return out.sort((a, b) => b.marketValue - a.marketValue);
}

export interface PortfolioSummary {
  cash: number;
  stocksValue: number;
  /** cash + stocksValue */
  total: number;
  /** Eldeki payların maliyeti */
  stocksCost: number;
  unrealized: number;
  realized: number;
  /** unrealized + realized */
  totalPL: number;
  /** Elde tutulanların getirisi: unrealized / stocksCost */
  returnPct: number;
  dayChange: number;
  /** Net aktarılan (yatırılan − çekilen) */
  netInvested: number;
}

export function summarize(
  transfers: InvestTransfer[],
  trades: Trade[],
  quotes: Record<string, Quote>,
  now = Date.now(),
): PortfolioSummary {
  const hs = holdings(trades, quotes, now);
  const cash = investCash(transfers, trades);
  const stocksValue = hs.reduce((s, h) => s + h.marketValue, 0);
  const stocksCost = hs.reduce((s, h) => s + h.cost, 0);
  const unrealized = stocksValue - stocksCost;
  let realized = 0;
  for (const p of positions(trades).values()) realized += p.realized;
  const netInvested = transfers.reduce((s, x) => s + (x.direction === 'in' ? x.amount : -x.amount), 0);
  return {
    cash,
    stocksValue: round2(stocksValue),
    total: round2(cash + stocksValue),
    stocksCost: round2(stocksCost),
    unrealized: round2(unrealized),
    realized: round2(realized),
    totalPL: round2(unrealized + realized),
    returnPct: stocksCost > 0 ? unrealized / stocksCost : 0,
    // Elde olanlar + bugün işlem görüp tamamen satılanlar
    dayChange: round2(
      [...new Set(trades.map((t) => t.symbol))].reduce((sum, sym) => sum + dayPL(trades, quotes[sym], sym, now).pl, 0),
    ),
    netInvested: round2(netInvested),
  };
}

/** Bir sembolün `at` anındaki (o güne ya da öncesine ait son) kapanış fiyatı. */
export function priceAt(q: Quote | undefined, at: number): number | null {
  if (!q || q.history.length === 0) return null;
  let found: number | null = null;
  for (const p of q.history) {
    if (p.t <= at) found = p.c;
    else break;
  }
  return found;
}

export type InvestPeriod = '1m' | '3m' | '6m' | '1y';
export const PERIOD_DAYS: Record<InvestPeriod, number> = { '1m': 30, '3m': 91, '6m': 182, '1y': 365 };

/**
 * Portföyün geçmiş bir andaki değeri: o andaki nakit + o anda eldeki lotlar × o günkü kapanış.
 * Fiyat geçmişi olmayan sembol için ortalama maliyet kullanılır. Hiç kayıt yoksa null.
 */
export function valueAt(
  transfers: InvestTransfer[],
  trades: Trade[],
  quotes: Record<string, Quote>,
  at: number,
): number | null {
  const firstEvent = Math.min(...transfers.map((x) => x.createdAt), ...trades.map((t) => t.createdAt));
  if (!Number.isFinite(firstEvent) || firstEvent > at) return null;
  let value = investCash(transfers, trades, at);
  for (const p of positions(trades, at).values()) {
    if (p.lots <= 0) continue;
    value += p.lots * (priceAt(quotes[p.symbol], at) ?? p.avgCost);
  }
  return round2(value);
}

/**
 * Dönem değişimi. Para yatırma/çekme getiri sayılmasın diye o arada yapılan net aktarım düşülür:
 * değişim = şimdiki değer − geçmiş değer − (dönemde net aktarılan).
 */
export function periodChange(
  transfers: InvestTransfer[],
  trades: Trade[],
  quotes: Record<string, Quote>,
  period: InvestPeriod,
  now: number,
): { from: number; startValue: number; change: number; changePct: number } | null {
  const from = now - PERIOD_DAYS[period] * 86_400_000;
  const startValue = valueAt(transfers, trades, quotes, from) ?? 0;
  const endValue = summarize(transfers, trades, quotes).total;
  const flows = transfers
    .filter((x) => x.createdAt > from && x.createdAt <= now)
    .reduce((s, x) => s + (x.direction === 'in' ? x.amount : -x.amount), 0);
  if (startValue === 0 && flows === 0) return null;
  const change = endValue - startValue - flows;
  const base = startValue + Math.max(0, flows);
  return { from, startValue: round2(startValue), change: round2(change), changePct: base > 0 ? change / base : 0 };
}

/** Defter tutarlılığı: zaman sırasıyla nakit hiç eksiye düşmemeli, hiçbir sembolde lot eksiye düşmemeli. */
export function ledgerError(transfers: InvestTransfer[], trades: Trade[]): string | null {
  type Ev = { t: number; kind: 'x'; v: InvestTransfer } | { t: number; kind: 'tr'; v: Trade };
  const evs: Ev[] = [
    ...transfers.map((v) => ({ t: v.createdAt, kind: 'x' as const, v })),
    ...trades.map((v) => ({ t: v.createdAt, kind: 'tr' as const, v })),
  ].sort((a, b) => a.t - b.t);
  let cash = 0;
  const lots = new Map<string, number>();
  for (const e of evs) {
    if (e.kind === 'x') cash += e.v.direction === 'in' ? e.v.amount : -e.v.amount;
    else {
      const l = lots.get(e.v.symbol) ?? 0;
      if (e.v.side === 'buy') {
        cash -= e.v.lots * e.v.price;
        lots.set(e.v.symbol, l + e.v.lots);
      } else {
        if (e.v.lots > l) return `${e.v.symbol} için eldeki lottan fazlası satılamaz.`;
        cash += e.v.lots * e.v.price;
        lots.set(e.v.symbol, l - e.v.lots);
      }
    }
    if (cash < -0.005) return 'Yatırım hesabındaki nakit yetersiz.';
  }
  return null;
}

/**
 * Her aktarımın ne kadarının hisse alımında ya da para çekmede kullanıldığını bulur (FIFO).
 * Nakit "parçalar" halinde tutulur: her yatırma ve her satış geliri bir parçadır. Alımlar ve
 * çekimler en eski parçadan başlayarak tüketir. Dönen harita: transfer id -> kullanılan tutar.
 */
export function transferUsage(transfers: InvestTransfer[], trades: Trade[]): Map<string, number> {
  type Ev = { t: number; order: number; kind: 'x'; v: InvestTransfer } | { t: number; order: number; kind: 'tr'; v: Trade };
  const evs: Ev[] = [
    ...transfers.map((v) => ({ t: v.createdAt, order: v.direction === 'in' ? 0 : 1, kind: 'x' as const, v })),
    ...trades.map((v) => ({ t: v.createdAt, order: v.side === 'sell' ? 0 : 1, kind: 'tr' as const, v })),
  ].sort((a, b) => a.t - b.t || a.order - b.order);

  // source: aktarım id'si; satış gelirleri için null
  const lots: { source: string | null; left: number }[] = [];
  const used = new Map<string, number>();
  for (const x of transfers) if (x.direction === 'in') used.set(x.id, 0);

  const consume = (amount: number) => {
    let need = amount;
    for (const lot of lots) {
      if (need <= 0.005) break;
      if (lot.left <= 0) continue;
      const take = Math.min(lot.left, need);
      lot.left -= take;
      need -= take;
      if (lot.source) used.set(lot.source, (used.get(lot.source) ?? 0) + take);
    }
  };

  for (const e of evs) {
    if (e.kind === 'x') {
      if (e.v.direction === 'in') lots.push({ source: e.v.id, left: e.v.amount });
      else consume(e.v.amount);
    } else if (e.v.side === 'buy') consume(e.v.lots * e.v.price);
    else lots.push({ source: null, left: e.v.lots * e.v.price });
  }
  for (const [k, v] of used) used.set(k, round2(v));
  return used;
}
