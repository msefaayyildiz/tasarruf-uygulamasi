import { Platform } from 'react-native';
import { create } from 'zustand';
import type { StateStorage } from 'zustand/middleware';

import { BASE_PATH, withBase } from './basePath';

/**
 * Web'de veri saklama modları:
 *  - temp:   ana link (site.com). Veriler yalnız bu sekmede (sessionStorage); sekme kapanınca silinir.
 *  - remote: kişisel link (site.com/s/<kod>). Veriler sunucuda; her cihazdan aynı link aynı veriyi açar.
 *  - native: mobil uygulama; bu modül devre dışı (AsyncStorage kullanılır).
 *
 * Kişisel link bir "taşıyıcı sır"dır: linki bilen herkes verilere erişir. Kod 192 bit rastgeledir.
 */

export type StorageMode = 'native' | 'temp' | 'remote';

const TOKEN_KEY = 'kk-session-token';
/** Ana linkteki (geçici) verilerin sekmedeki anahtarı — store'daki persist adıyla aynı. */
const TEMP_KEY = 'kucuk-isler-v1';
const TOKEN_RE = /^[A-Za-z0-9_-]{32}$/;
const SAVE_DELAY_MS = 600;
const RETRY_MS = 5000;

function detect(): { mode: StorageMode; token: string | null } {
  if (Platform.OS !== 'web') return { mode: 'native', token: null };
  if (typeof window === 'undefined') return { mode: 'temp', token: null };
  // Site bir alt yolda olabilir (ör. /tasarruf/s/<kod>); önek çıkarılıp bakılır.
  const path = window.location.pathname.startsWith(BASE_PATH)
    ? window.location.pathname.slice(BASE_PATH.length)
    : window.location.pathname;
  const m = /^\/s\/([A-Za-z0-9_-]{32})\/?$/.exec(path);
  if (m) {
    window.sessionStorage.setItem(TOKEN_KEY, m[1]);
    return { mode: 'remote', token: m[1] };
  }
  const saved = window.sessionStorage.getItem(TOKEN_KEY);
  if (saved && TOKEN_RE.test(saved)) return { mode: 'remote', token: saved };
  return { mode: 'temp', token: null };
}

/** Uygulama açılırken bir kez belirlenir (sayfa yenilenince aynı sekmede korunur). */
export const session = detect();

export function personalLink(token: string): string {
  return `${window.location.origin}${withBase(`/s/${token}`)}`;
}

// ------------------------------------------------------------------ senkron durumu

export type SyncStatus = 'idle' | 'loading' | 'saving' | 'saved' | 'offline' | 'notfound' | 'error';

interface SyncState {
  status: SyncStatus;
  /** Sunucudaki son kayıt zamanı (epoch ms) */
  savedAt: number | null;
  /** Başka bir cihazdaki değişiklik yüzünden veriler yeniden yüklendiyse artar (bildirim için). */
  conflicts: number;
}

export const useSync = create<SyncState>(() => ({ status: 'idle', savedAt: null, conflicts: 0 }));
const setSync = (patch: Partial<SyncState>) => useSync.setState(patch);

// ------------------------------------------------------------------ sunucu API'si

interface SessionPayload {
  data: Record<string, unknown>;
  version: number;
  updatedAt: number;
}

/** Yeni kişisel link oluşturur; verilen veriyle başlar. */
export async function createSession(data: Record<string, unknown>): Promise<string> {
  const r = await fetch(withBase('/api/sessions'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ data }),
  });
  if (r.status === 429) throw new Error('Çok fazla link oluşturuldu. Biraz sonra tekrar dene.');
  if (!r.ok) throw new Error('Kişisel link oluşturulamadı. Bağlantını kontrol et.');
  const j = (await r.json()) as { token: string };
  return j.token;
}

export async function deleteSession(token: string): Promise<void> {
  const r = await fetch(withBase(`/api/sessions/${token}`), { method: 'DELETE' });
  if (!r.ok && r.status !== 404) throw new Error('Link silinemedi.');
}

/** Kişisel linke geçer (sayfa o linkle yeniden yüklenir, veriler sunucudan gelir). */
export function openSession(token: string) {
  // Geçici veriler artık linkte; sekmedeki kopya kalmasın.
  window.sessionStorage.removeItem(TEMP_KEY);
  window.sessionStorage.setItem(TOKEN_KEY, token);
  window.location.assign(withBase(`/s/${token}`));
}

/** Kişisel linkten çıkar: bu sekme ana linke döner (sunucudaki veriler silinmez). */
export function leaveSession() {
  window.sessionStorage.removeItem(TOKEN_KEY);
  window.sessionStorage.removeItem(TEMP_KEY);
  window.location.assign(withBase('/'));
}

// ------------------------------------------------------------------ zustand depoları

/** Sunucuya gönderilmeyen alanlar (fiyat önbelleği tekrar indirilebilir). */
function stripForServer(value: string): string {
  const parsed = JSON.parse(value) as { state?: Record<string, unknown> };
  if (parsed.state) {
    const { quotes: _quotes, ...rest } = parsed.state;
    parsed.state = rest;
  }
  return JSON.stringify(parsed);
}

let version = 0;
let lastSaved = '';
let pending: string | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
/** Yükleme başarısızsa kaydetme kilitlenir: boş veri sunucudakinin üstüne yazılmasın. */
let locked = true;
let conflictHandler: (() => void) | null = null;

/** Çakışmada (başka cihaz yazdıysa) store'un yeniden yüklenmesi için. */
export function onRemoteConflict(fn: () => void) {
  conflictHandler = fn;
}

async function flush(): Promise<void> {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  if (locked || pending === null || !session.token) return;
  const body = pending;
  pending = null;
  setSync({ status: 'saving' });
  try {
    const r = await fetch(withBase(`/api/sessions/${session.token}`), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: JSON.parse(body), baseVersion: version }),
    });
    if (r.ok) {
      const j = (await r.json()) as { version: number; updatedAt: number };
      version = j.version;
      lastSaved = body;
      setSync({ status: pending ? 'saving' : 'saved', savedAt: j.updatedAt });
      if (pending) schedule();
      return;
    }
    if (r.status === 409) {
      // Başka bir cihaz daha yeni veri kaydetmiş: üstüne yazma, sunucudakini yükle.
      const j = (await r.json()) as SessionPayload;
      version = j.version;
      lastSaved = JSON.stringify(j.data);
      setSync({ status: 'saved', savedAt: j.updatedAt, conflicts: useSync.getState().conflicts + 1 });
      conflictHandler?.();
      return;
    }
    if (r.status === 404) {
      locked = true;
      setSync({ status: 'notfound' });
      return;
    }
    throw new Error(String(r.status));
  } catch {
    // Ağ hatası: değişikliği kaybetme, biraz sonra tekrar dene.
    pending = pending ?? body;
    setSync({ status: 'offline' });
    if (!timer) timer = setTimeout(() => void flush(), RETRY_MS);
  }
}

function schedule() {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void flush(), SAVE_DELAY_MS);
}

const remoteStorage: StateStorage = {
  getItem: async () => {
    if (!session.token) return null;
    setSync({ status: 'loading' });
    try {
      const r = await fetch(withBase(`/api/sessions/${session.token}`), { headers: { Accept: 'application/json' } });
      if (r.status === 404) {
        locked = true;
        setSync({ status: 'notfound' });
        return null;
      }
      if (!r.ok) throw new Error(String(r.status));
      const j = (await r.json()) as SessionPayload;
      version = j.version;
      const value = JSON.stringify(j.data);
      lastSaved = Object.keys(j.data).length ? stripForServer(value) : '';
      locked = false;
      setSync({ status: 'saved', savedAt: j.updatedAt });
      return Object.keys(j.data).length ? value : null;
    } catch {
      locked = true;
      setSync({ status: 'error' });
      return null;
    }
  },
  setItem: (_name, value) => {
    if (locked) return;
    const stripped = stripForServer(value);
    if (stripped === lastSaved) return;
    pending = stripped;
    schedule();
  },
  removeItem: () => {},
};

const tempStorage: StateStorage = {
  getItem: (name) => window.sessionStorage.getItem(name),
  setItem: (name, value) => window.sessionStorage.setItem(name, value),
  removeItem: (name) => window.sessionStorage.removeItem(name),
};

/** Sunucu tarafında (SSR/derleme) ve testte tarayıcı API'si yoksa hiçbir şey saklamaz. */
const noopStorage: StateStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };

/** Web için uygun zustand deposu; native'de null döner (AsyncStorage kullanılır). */
export function webStateStorage(): StateStorage | null {
  if (session.mode === 'native') return null;
  if (typeof window === 'undefined') return noopStorage;
  if (session.mode === 'remote') {
    // Sekme arka plana geçince bekleyen değişikliği hemen gönder.
    window.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') void flush();
    });
    return remoteStorage;
  }
  // Ana link: önceki sürümlerin localStorage'a bıraktığı veriyi temizle (veriler kalıcı olmamalı).
  try {
    window.localStorage.removeItem(TEMP_KEY);
  } catch {
    // tarayıcı izin vermiyorsa önemli değil
  }
  return tempStorage;
}

/** Bekleyen kaydı hemen gönderir (ör. linkten çıkmadan önce). */
export function flushNow(): Promise<void> {
  return flush();
}

/** Yükleme hatasından sonra tekrar dene. */
export function retryLoad() {
  window.location.reload();
}
