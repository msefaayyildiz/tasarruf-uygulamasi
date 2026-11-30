/**
 * Para ve tarih biçimlendirme. Intl'e güvenmiyoruz (Hermes'te yerel ayar
 * desteği cihaza göre değişiyor); Türkçe biçimi elle üretiyoruz.
 */

export const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
export const MONTHS_SHORT = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
/** Pazartesi'den başlar. */
export const WEEKDAYS_SHORT = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
/** Date.getDay() sırasıyla (Pazar = 0). */
export const WEEKDAYS_LONG = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];

function groupThousands(intPart: string): string {
  return intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** 1275 -> "₺1.275", 12.5 -> "₺12,50". sign: '+' / '-' ön eki ekler. */
export function formatTL(value: number, opts: { sign?: '+' | '-'; compact?: boolean } = {}): string {
  const abs = Math.abs(value);
  let body: string;
  if (opts.compact && abs >= 1000) {
    const k = abs / 1000;
    body = (k >= 100 ? Math.round(k).toString() : k.toFixed(1).replace(/\.0$/, '')).replace('.', ',') + 'B';
  } else {
    const rounded = Math.round(abs * 100) / 100;
    const [i, d] = rounded.toFixed(2).split('.');
    body = groupThousands(i) + (d === '00' ? '' : ',' + d);
  }
  return `${opts.sign ?? ''}₺${body}`;
}

/** Kullanıcının yazdığı tutarı sayıya çevirir: "1.250,50", "12,5", "12.5". Geçersizse null. */
export function parseAmount(input: string): number | null {
  let s = input.trim().replace(/\s|₺/g, '');
  if (!s) return null;
  if (s.includes(',')) {
    // Türkçe biçim: nokta binlik, virgül ondalık
    s = s.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    // "1.250" gibi yalnız binlik noktalı
    s = s.replace(/\./g, '');
  }
  const n = Number(s);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n * 100) / 100;
}

/** Sayıyı tutar alanında gösterilecek metne çevirir: 15000 -> "15.000", 12.5 -> "12,50". */
export function amountToInput(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value) || value <= 0) return '';
  const [i, d] = (Math.round(value * 100) / 100).toFixed(2).split('.');
  return groupThousands(i) + (d === '00' ? '' : ',' + d);
}

const MAX_INT_DIGITS = 12;

/**
 * Tutar alanına yazılanı canlı olarak biçimlendirir (binlik nokta, ondalık virgül, en fazla 2 kuruş hanesi).
 * prev: alanın bir önceki değeri; silme ve "." tuşunu doğru yorumlamak için gerekir.
 *   "15000"      -> "15.000"
 *   "1.250."     -> "1.250,"   (sona yazılan nokta ondalık ayıracı sayılır)
 *   "1.25000,505"-> "125.000,50"
 */
export function formatAmountInput(next: string, prev = ''): string {
  let s = next;

  // Tek karakter silindiyse ve silinen bir binlik noktasıysa, ondan önceki rakamı sil.
  if (s.length === prev.length - 1) {
    let i = 0;
    while (i < s.length && s[i] === prev[i]) i++;
    if (prev[i] === '.' && i > 0) s = s.slice(0, i - 1) + s.slice(i);
  }

  // Sona yeni yazılan "." ondalık ayıracıdır (Android decimal-pad nokta gösterebilir).
  if (s.length === prev.length + 1 && s.endsWith('.') && !prev.includes(',')) {
    s = s.slice(0, -1) + ',';
  }

  s = s.replace(/[^\d,]/g, '');
  const comma = s.indexOf(',');
  let intPart = comma === -1 ? s : s.slice(0, comma);
  const decPart = comma === -1 ? null : s.slice(comma + 1).replace(/,/g, '').slice(0, 2);

  intPart = intPart.replace(/^0+(?=\d)/, '').slice(0, MAX_INT_DIGITS);
  if (intPart === '' && decPart !== null) intPart = '0';

  const grouped = groupThousands(intPart);
  return decPart === null ? grouped : `${grouped},${decPart}`;
}

const pad = (n: number) => n.toString().padStart(2, '0');

export function formatTime(ts: number): string {
  const d = new Date(ts);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** "25 Kasım 2026" */
export function formatDate(ts: number, withYear = true): string {
  const d = new Date(ts);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}${withYear ? ' ' + d.getFullYear() : ''}`;
}

/** Gün başlığı: "Bugün", "Dün" ya da "23 Kasım, Pazartesi". */
export function formatDayHeader(ts: number, now = Date.now()): string {
  const d = new Date(ts);
  const today = new Date(now);
  const dayMs = 86_400_000;
  const startToday = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const startD = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((startToday - startD) / dayMs);
  if (diff === 0) return 'Bugün';
  if (diff === 1) return 'Dün';
  const sameYear = d.getFullYear() === today.getFullYear();
  return `${formatDate(ts, !sameYear)}, ${WEEKDAYS_LONG[d.getDay()]}`;
}

/**
 * Oranı Türkçe yüzde olarak yazar: 0.0346 -> "%3,46". sign: true ise artıya "+" ekler
 * (eksi her zaman "−" ile yazılır). digits: ondalık hane sayısı.
 */
export function formatPct(ratio: number, opts: { sign?: boolean; digits?: number } = {}): string {
  const digits = opts.digits ?? 2;
  const v = ratio * 100;
  const abs = Math.abs(v).toFixed(digits).replace('.', ',');
  const prefix = v < 0 && Math.abs(v) >= 0.5 * 10 ** -digits ? '−' : opts.sign && v > 0 ? '+' : '';
  return `${prefix}%${abs}`;
}

/** Tutarı işaretiyle yazar: 973.5 -> "+₺973,50", -12 -> "−₺12". */
export function formatSignedTL(value: number): string {
  if (Math.abs(value) < 0.005) return formatTL(0);
  return (value > 0 ? '+' : '−') + formatTL(Math.abs(value));
}
