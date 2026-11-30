import type { Transaction, TxKind, TxNature } from './types';

type Seed = [title: string, amount: number, kind: TxKind, nature: TxNature | null, categoryId: string];

const SPENDS: Seed[] = [
  ['Kahve', 120, 'expense', 'want', 'coffee'],
  ['Kahve', 120, 'saving', 'want', 'coffee'],
  ['Hamburger', 450, 'expense', 'want', 'food'],
  ['Market alışverişi', 850, 'expense', 'need', 'market'],
  ['Otobüs kartı', 300, 'expense', 'need', 'transport'],
  ['Yeni kulaklık', 1800, 'saving', 'want', 'shopping'],
  ['Sinema', 250, 'expense', 'want', 'fun'],
  ['Elektrik faturası', 650, 'expense', 'need', 'bills'],
  ['Taksi', 220, 'saving', 'want', 'transport'],
  ['Eczane', 180, 'expense', 'need', 'health'],
  ['Tatlı', 140, 'saving', 'want', 'food'],
  ['Kitap', 260, 'expense', 'need', 'education'],
  ['Oyun', 900, 'saving', 'want', 'fun'],
  ['Döner', 200, 'expense', 'want', 'food'],
];

/** Son ~90 güne yayılmış, gerçekçi örnek kayıtlar üretir (ekranları denemek için). */
export function makeSampleData(now = Date.now()): Transaction[] {
  const out: Transaction[] = [];
  const day = 86_400_000;
  let seed = 7;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let d = 0; d < 90; d++) {
    const perDay = Math.floor(rand() * 3);
    for (let i = 0; i < perDay; i++) {
      const [title, amount, kind, nature, categoryId] = SPENDS[Math.floor(rand() * SPENDS.length)];
      const jitter = Math.round(amount * (0.8 + rand() * 0.4));
      const hour = 8 + Math.floor(rand() * 14);
      const base = new Date(now - d * day);
      base.setHours(hour, Math.floor(rand() * 60), 0, 0);
      if (base.getTime() > now) continue;
      out.push({ id: `sample-${d}-${i}`, title, amount: jitter, kind, nature, categoryId, createdAt: base.getTime() });
    }
  }
  // Her ayın 1'inde maaş
  for (let m = 0; m < 3; m++) {
    const n = new Date(now);
    const d = new Date(n.getFullYear(), n.getMonth() - m, 1, 9, 0);
    out.push({ id: `sample-salary-${m}`, title: 'Maaş', amount: 25000, kind: 'income', nature: null, categoryId: 'salary', createdAt: d.getTime() });
  }
  return out;
}
