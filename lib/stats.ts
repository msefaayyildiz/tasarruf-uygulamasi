import { MONTHS, MONTHS_SHORT, WEEKDAYS_SHORT } from './format';
import type { Period, Transaction, TxKind } from './types';

export interface Range {
  start: number; // dahil
  end: number; // hariç
  label: string;
}

export interface Totals {
  expense: number;
  saving: number;
  income: number;
  /** Keyfi harcama toplamı */
  want: number;
  /** Zorunlu harcama toplamı */
  need: number;
  /** gelir - harcama */
  net: number;
  count: number;
}

export interface Bucket {
  label: string;
  start: number;
  end: number;
  expense: number;
  saving: number;
  income: number;
}

export interface CategoryTotal {
  categoryId: string;
  total: number;
  count: number;
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** Pazartesi 00:00 */
export function startOfWeek(ts: number): Date {
  const d = startOfDay(new Date(ts));
  const dow = (d.getDay() + 6) % 7; // Pzt = 0
  d.setDate(d.getDate() - dow);
  return d;
}

/**
 * offset = 0 içinde bulunulan dönem, -1 bir önceki, ... (pozitif değerler gelecek).
 */
export function getRange(period: Period, offset = 0, now = Date.now()): Range {
  const n = new Date(now);
  if (period === 'week') {
    const s = startOfWeek(now);
    s.setDate(s.getDate() + offset * 7);
    const e = new Date(s);
    e.setDate(e.getDate() + 7);
    const last = new Date(e.getTime() - 1);
    const sameMonth = s.getMonth() === last.getMonth();
    const label = sameMonth
      ? `${s.getDate()}–${last.getDate()} ${MONTHS_SHORT[s.getMonth()]}`
      : `${s.getDate()} ${MONTHS_SHORT[s.getMonth()]} – ${last.getDate()} ${MONTHS_SHORT[last.getMonth()]}`;
    return { start: s.getTime(), end: e.getTime(), label };
  }
  if (period === 'month') {
    const s = new Date(n.getFullYear(), n.getMonth() + offset, 1);
    const e = new Date(s.getFullYear(), s.getMonth() + 1, 1);
    return { start: s.getTime(), end: e.getTime(), label: `${MONTHS[s.getMonth()]} ${s.getFullYear()}` };
  }
  const s = new Date(n.getFullYear() + offset, 0, 1);
  const e = new Date(s.getFullYear() + 1, 0, 1);
  return { start: s.getTime(), end: e.getTime(), label: `${s.getFullYear()}` };
}

export function inRange(txs: Transaction[], r: Pick<Range, 'start' | 'end'>): Transaction[] {
  return txs.filter((t) => t.createdAt >= r.start && t.createdAt < r.end);
}

export function totals(txs: Transaction[]): Totals {
  const t: Totals = { expense: 0, saving: 0, income: 0, want: 0, need: 0, net: 0, count: txs.length };
  for (const x of txs) {
    t[x.kind] += x.amount;
    if (x.kind === 'expense') {
      if (x.nature === 'want') t.want += x.amount;
      else if (x.nature === 'need') t.need += x.amount;
    }
  }
  t.net = t.income - t.expense;
  return t;
}

/** Hafta: 7 gün, Ay: ayın günleri, Yıl: 12 ay. */
export function buckets(txs: Transaction[], period: Period, range: Range): Bucket[] {
  const out: Bucket[] = [];
  const s = new Date(range.start);
  if (period === 'year') {
    for (let m = 0; m < 12; m++) {
      const bs = new Date(s.getFullYear(), m, 1).getTime();
      const be = new Date(s.getFullYear(), m + 1, 1).getTime();
      out.push({ label: MONTHS_SHORT[m], start: bs, end: be, expense: 0, saving: 0, income: 0 });
    }
  } else {
    const days = period === 'week' ? 7 : new Date(s.getFullYear(), s.getMonth() + 1, 0).getDate();
    for (let i = 0; i < days; i++) {
      const bs = new Date(s.getFullYear(), s.getMonth(), s.getDate() + i).getTime();
      const be = new Date(s.getFullYear(), s.getMonth(), s.getDate() + i + 1).getTime();
      out.push({ label: period === 'week' ? WEEKDAYS_SHORT[i] : String(i + 1), start: bs, end: be, expense: 0, saving: 0, income: 0 });
    }
  }
  for (const x of inRange(txs, range)) {
    const b = out.find((b) => x.createdAt >= b.start && x.createdAt < b.end);
    if (b) b[x.kind] += x.amount;
  }
  return out;
}

export function byCategory(txs: Transaction[], kind: TxKind = 'expense'): CategoryTotal[] {
  const map = new Map<string, CategoryTotal>();
  for (const x of txs) {
    if (x.kind !== kind) continue;
    const cur = map.get(x.categoryId) ?? { categoryId: x.categoryId, total: 0, count: 0 };
    cur.total += x.amount;
    cur.count += 1;
    map.set(x.categoryId, cur);
  }
  return [...map.values()].sort((a, b) => b.total - a.total);
}

/** Aynı başlıklı kayıtları (büyük/küçük harf duyarsız) toplar. */
export function topItems(txs: Transaction[], kind: TxKind, n = 5): { title: string; total: number; count: number }[] {
  const map = new Map<string, { title: string; total: number; count: number }>();
  for (const x of txs) {
    if (x.kind !== kind) continue;
    const key = x.title.trim().toLocaleLowerCase('tr');
    const cur = map.get(key) ?? { title: x.title.trim(), total: 0, count: 0 };
    cur.total += x.amount;
    cur.count += 1;
    map.set(key, cur);
  }
  return [...map.values()].sort((a, b) => b.total - a.total).slice(0, n);
}

/** Bugünden geriye, art arda en az bir "vazgeçtim" kaydı olan gün sayısı. */
export function savingStreak(txs: Transaction[], now = Date.now()): number {
  const days = new Set(
    txs.filter((t) => t.kind === 'saving').map((t) => startOfDay(new Date(t.createdAt)).getTime()),
  );
  let streak = 0;
  const d = startOfDay(new Date(now));
  // Bugün henüz kayıt yoksa seri dünden sayılır.
  if (!days.has(d.getTime())) d.setDate(d.getDate() - 1);
  while (days.has(d.getTime())) {
    streak++;
    d.setDate(d.getDate() - 1);
  }
  return streak;
}

/** Keyfi harcamada vazgeçme oranı: tasarruf / (tasarruf + keyfi harcama), 0..1. */
export function resistRate(t: Totals): number {
  const denom = t.saving + t.want;
  return denom === 0 ? 0 : t.saving / denom;
}
