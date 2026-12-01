import { Platform } from 'react-native';

import { withBase } from './basePath';
import { bistName } from './bist';
import type { PricePoint, Quote } from './types';

/**
 * BİST fiyatları. Hiçbiri resmi API değildir; veriler ~15 dk gecikmelidir ve yalnız takip içindir.
 * Hiçbir kullanıcı verisi gönderilmez; isteklerde yalnız hisse kodu bulunur.
 *
 * Ana kaynak: Yahoo Finance grafik servisi (fiyat + 1 yıllık günlük kapanış).
 * Yedek (Yahoo hata verirse): TradingView tarama servisi (fiyat, günlük değişim, ad)
 *   + İş Yatırım'ın kendi sitesinin kullandığı veri servisi (1 yıllık günlük kapanış).
 */
const BASE = 'https://query1.finance.yahoo.com/v8/finance/chart/';

/**
 * Web'de Yahoo ve İş Yatırım tarayıcıdan gelen isteklere izin vermiyor (CORS); istekler
 * sitenin kendi sunucusu üzerinden gider (server/server.mjs → /api/proxy/...).
 * TradingView tarayıcıya izin verdiği için doğrudan çağrılır.
 */
const VIA_PROXY = Platform.OS === 'web';
const TIMEOUT_MS = 12_000;

export class MarketError extends Error {
  constructor(
    message: string,
    readonly code: 'not_found' | 'network' | 'bad_data',
  ) {
    super(message);
  }
}

/** "thyao" -> "THYAO"; ".IS" ekini ve boşlukları atar. */
export function normalizeSymbol(input: string): string {
  return input
    .trim()
    .toLocaleUpperCase('tr')
    .replace(/İ/g, 'I')
    .replace(/\.IS$/i, '')
    .replace(/[^A-Z0-9]/g, '');
}

interface ChartResponse {
  chart?: {
    result?: {
      meta?: {
        symbol?: string;
        currency?: string;
        regularMarketPrice?: number;
        regularMarketChangePercent?: number;
        regularMarketTime?: number;
        longName?: string;
        shortName?: string;
      };
      timestamp?: number[];
      indicators?: { quote?: { close?: (number | null)[] }[] };
    }[];
    error?: { code?: string; description?: string } | null;
  };
}

/** Yahoo'nun büyük harfli/İngilizce karakterli şirket adını okunur hale getirir. */
function tidyName(name: string | undefined, symbol: string): string {
  if (!name) return symbol;
  const n = name.replace(/\s+/g, ' ').trim();
  return n.length > 0 ? n : symbol;
}

/** Zaman aşımlı istek; ağ hatasını MarketError('network')'e çevirir. */
async function request(url: string, init?: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch {
    throw new MarketError('Fiyat alınamadı. İnternet bağlantını kontrol et.', 'network');
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Hisse fiyatını getirir: önce Yahoo, hata olursa yedek kaynak.
 * İki kaynak da "bulunamadı" derse not_found, aksi halde ağ hatası fırlatır.
 */
export async function fetchQuote(symbol: string): Promise<Quote> {
  const sym = normalizeSymbol(symbol);
  if (!sym) throw new MarketError('Geçersiz hisse kodu.', 'not_found');
  try {
    return await fetchYahoo(sym);
  } catch (primaryError) {
    try {
      return await fetchBackup(sym);
    } catch (backupError) {
      const bothMissing =
        primaryError instanceof MarketError &&
        primaryError.code === 'not_found' &&
        backupError instanceof MarketError &&
        backupError.code === 'not_found';
      if (bothMissing) throw new MarketError(`${sym} kodlu bir BİST hissesi bulunamadı.`, 'not_found');
      throw new MarketError('Fiyat alınamadı: fiyat servislerine ulaşılamıyor. Biraz sonra tekrar dene.', 'network');
    }
  }
}

/** Ana kaynak: Yahoo Finance. */
export async function fetchYahoo(sym: string): Promise<Quote> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let res: Response;
  try {
    const yahooUrl = VIA_PROXY
      ? withBase(`/api/proxy/yahoo/${encodeURIComponent(sym)}`)
      : `${BASE}${encodeURIComponent(sym)}.IS?range=1y&interval=1d`;
    res = await fetch(yahooUrl, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
  } catch {
    throw new MarketError('Fiyat alınamadı. İnternet bağlantını kontrol et.', 'network');
  } finally {
    clearTimeout(timer);
  }
  if (res.status === 404) throw new MarketError(`${sym} kodlu bir BİST hissesi bulunamadı.`, 'not_found');
  if (!res.ok) throw new MarketError(`Fiyat servisi yanıt vermedi (${res.status}).`, 'network');

  let data: ChartResponse;
  try {
    data = (await res.json()) as ChartResponse;
  } catch {
    throw new MarketError('Fiyat verisi okunamadı.', 'bad_data');
  }
  const r = data.chart?.result?.[0];
  const meta = r?.meta;
  if (!r || !meta || typeof meta.regularMarketPrice !== 'number') {
    throw new MarketError(`${sym} için fiyat bulunamadı.`, 'not_found');
  }
  if (meta.currency && meta.currency !== 'TRY') {
    throw new MarketError(`${sym} TL cinsinden işlem görmüyor.`, 'bad_data');
  }

  const ts = r.timestamp ?? [];
  const closes = r.indicators?.quote?.[0]?.close ?? [];
  const history: PricePoint[] = [];
  for (let i = 0; i < ts.length; i++) {
    const c = closes[i];
    if (typeof c === 'number' && Number.isFinite(c)) history.push({ t: ts[i] * 1000, c: Math.round(c * 100) / 100 });
  }

  const price = Math.round(meta.regularMarketPrice * 100) / 100;
  const pct = meta.regularMarketChangePercent;
  const prevClose =
    typeof pct === 'number' && pct > -100
      ? price / (1 + pct / 100)
      : history.length >= 2
        ? history[history.length - 2].c
        : price;

  return {
    symbol: sym,
    name: tidyName(meta.longName ?? meta.shortName, sym),
    price,
    prevClose: Math.round(prevClose * 100) / 100,
    marketTime: (meta.regularMarketTime ?? 0) * 1000,
    fetchedAt: Date.now(),
    history,
    source: 'yahoo',
  };
}

// ------------------------------------------------------------------ Yedek kaynak

const TV_SCAN = 'https://scanner.tradingview.com/turkey/scan';
const ISY_HISTORY = 'https://www.isyatirim.com.tr/_layouts/15/Isyatirim.Website/Common/Data.aspx/HisseTekil';

const pad2 = (n: number) => String(n).padStart(2, '0');
/** İş Yatırım tarih biçimi: gg-aa-yyyy */
const isyDate = (d: Date) => `${pad2(d.getDate())}-${pad2(d.getMonth() + 1)}-${d.getFullYear()}`;

interface TvScanResponse {
  totalCount?: number;
  data?: { s?: string; d?: unknown[] }[];
}

/** TradingView: güncel (gecikmeli) fiyat, günlük değişim yüzdesi ve şirket adı. */
async function fetchTradingView(sym: string): Promise<{ price: number; changePct: number | null; name: string | null }> {
  const res = await request(TV_SCAN, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ symbols: { tickers: [`BIST:${sym}`] }, columns: ['close', 'change', 'description', 'currency'] }),
  });
  if (!res.ok) throw new MarketError(`Yedek fiyat servisi yanıt vermedi (${res.status}).`, 'network');
  let data: TvScanResponse;
  try {
    data = (await res.json()) as TvScanResponse;
  } catch {
    throw new MarketError('Yedek fiyat verisi okunamadı.', 'bad_data');
  }
  const row = data.data?.[0]?.d;
  if (!row || typeof row[0] !== 'number') throw new MarketError(`${sym} için fiyat bulunamadı.`, 'not_found');
  if (typeof row[3] === 'string' && row[3] !== 'TRY') throw new MarketError(`${sym} TL cinsinden işlem görmüyor.`, 'bad_data');
  return {
    price: row[0],
    changePct: typeof row[1] === 'number' ? row[1] : null,
    name: typeof row[2] === 'string' ? row[2] : null,
  };
}

interface IsyResponse {
  ok?: boolean;
  value?: { HGDG_TARIH?: string; HGDG_KAPANIS?: number }[];
}

/** İş Yatırım: son 1 yılın günlük kapanışları (eskiden yeniye). */
async function fetchIsYatirimHistory(sym: string): Promise<PricePoint[]> {
  const now = new Date();
  // Bitiş yarın: günün kapanışı servise eklendiyse kesin dahil olsun (servis bunu gün sonundan biraz sonra ekler).
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const start = new Date(now.getFullYear() - 1, now.getMonth(), now.getDate());
  const url = `${VIA_PROXY ? withBase('/api/proxy/isy') : ISY_HISTORY}?hisse=${encodeURIComponent(sym)}&startdate=${isyDate(start)}&enddate=${isyDate(end)}`;
  const res = await request(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new MarketError(`Yedek geçmiş servisi yanıt vermedi (${res.status}).`, 'network');
  let data: IsyResponse;
  try {
    data = (await res.json()) as IsyResponse;
  } catch {
    throw new MarketError('Yedek geçmiş verisi okunamadı.', 'bad_data');
  }
  const out: PricePoint[] = [];
  for (const row of data.value ?? []) {
    const m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(row.HGDG_TARIH ?? '');
    const c = row.HGDG_KAPANIS;
    if (!m || typeof c !== 'number' || !Number.isFinite(c)) continue;
    // Gün kapanışını temsil etsin diye 18:00 (yerel saat) alınır.
    const t = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]), 18).getTime();
    out.push({ t, c: Math.round(c * 100) / 100 });
  }
  return out.sort((a, b) => a.t - b.t);
}

/**
 * Yedek kaynak: fiyat TradingView'den, geçmiş İş Yatırım'dan (paralel).
 * TradingView ulaşılamazsa İş Yatırım'ın son kapanışı fiyat olarak kullanılır.
 */
export async function fetchBackup(sym: string): Promise<Quote> {
  const [tv, hist] = await Promise.allSettled([fetchTradingView(sym), fetchIsYatirimHistory(sym)]);
  const history = hist.status === 'fulfilled' ? hist.value : [];
  const last = history[history.length - 1];

  let price: number;
  let prevClose: number;
  let name: string | null = null;
  if (tv.status === 'fulfilled') {
    price = Math.round(tv.value.price * 100) / 100;
    name = tv.value.name;
    const pct = tv.value.changePct;
    prevClose = pct !== null && pct > -100 ? price / (1 + pct / 100) : history.length >= 2 ? history[history.length - 2].c : price;
  } else if (last) {
    price = last.c;
    prevClose = history.length >= 2 ? history[history.length - 2].c : price;
  } else {
    // İkisi de veri vermedi: TradingView'in hatasını (bulunamadı / ağ) aynen ilet.
    throw tv.reason instanceof MarketError ? tv.reason : new MarketError('Yedek fiyat alınamadı.', 'network');
  }

  return {
    symbol: sym,
    // Listede varsa Türkçe kısa ad (yedek kaynak adları Türkçe karakter içermiyor).
    name: bistName(sym) ?? tidyName(name ?? undefined, sym),
    price,
    prevClose: Math.round(prevClose * 100) / 100,
    marketTime: tv.status === 'fulfilled' ? Date.now() : (last?.t ?? Date.now()),
    fetchedAt: Date.now(),
    history,
    source: 'backup',
  };
}

/** Birden çok sembolü aynı anda en fazla `concurrency` istekle çeker; hata verenleri ayrı döndürür. */
export async function fetchQuotes(
  symbols: string[],
  concurrency = 4,
): Promise<{ quotes: Quote[]; failed: { symbol: string; error: string }[] }> {
  const quotes: Quote[] = [];
  const failed: { symbol: string; error: string }[] = [];
  const queue = [...new Set(symbols.map(normalizeSymbol))].filter(Boolean);
  async function worker() {
    for (let s = queue.shift(); s !== undefined; s = queue.shift()) {
      try {
        quotes.push(await fetchQuote(s));
      } catch (e) {
        failed.push({ symbol: s, error: e instanceof Error ? e.message : 'Bilinmeyen hata' });
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, queue.length) }, worker));
  return { quotes, failed };
}
