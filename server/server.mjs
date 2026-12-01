// Tasarruf Uygulaması — web sunucusu (ek bağımlılık yok; Node.js >= 18).
//
// Görevleri:
//   1) `npx expo export --platform web` çıktısını (dist/) yayınlamak; bilinmeyen yollar index.html'e düşer (SPA).
//   2) Kişisel link verilerini saklamak: /api/sessions  (her link = DATA_DIR/sessions/<kod>.json)
//   3) Tarayıcının CORS nedeniyle doğrudan erişemediği fiyat kaynaklarına aracılık etmek: /api/proxy/...
//
// Ortam değişkenleri:
//   PORT=3000  HOST=127.0.0.1  DIST_DIR=<proje>/dist  DATA_DIR=<proje>/data
//   BASE_PATH=/tasarruf   (site bir alt yolda yayınlanıyorsa; app.json → experiments.baseUrl ile aynı olmalı)
//   TRUST_PROXY=1   (nginx arkasında: istemci IP'si X-Forwarded-For'dan okunur)
//
// Güvenlik notu: kişisel link bir "taşıyıcı sır"dır; linki bilen herkes verilere erişir.
// Kodlar 192 bit rastgeledir ve sunucu kayıtlarında maskelenir.

import { createServer } from 'node:http';
import { Buffer } from 'node:buffer';
import { randomBytes } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT ?? 3000);
const HOST = process.env.HOST ?? '127.0.0.1';
const DIST_DIR = resolve(process.env.DIST_DIR ?? join(ROOT, 'dist'));
const DATA_DIR = resolve(process.env.DATA_DIR ?? join(ROOT, 'data'));
const SESSIONS_DIR = join(DATA_DIR, 'sessions');
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
// "/tasarruf/" → "/tasarruf"; kök için boş.
const BASE_PATH = (process.env.BASE_PATH ?? '').replace(/\/+$/, '');

const MAX_BODY_BYTES = 2 * 1024 * 1024; // bir kişinin tüm verisi için fazlasıyla yeterli
const TOKEN_RE = /^[A-Za-z0-9_-]{32}$/;
const SYMBOL_RE = /^[A-Z0-9]{2,10}$/;
const DATE_RE = /^\d{2}-\d{2}-\d{4}$/;
const CREATE_LIMIT_PER_HOUR = 30;
const UPSTREAM_TIMEOUT_MS = 12_000;

// ------------------------------------------------------------------ yardımcılar

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  // Kişisel linkteki kod başka sitelere Referer ile sızmasın.
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self' https://scanner.tradingview.com",
    "manifest-src 'self'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
  ].join('; '),
};

function send(res, status, body, headers = {}) {
  res.writeHead(status, { ...SECURITY_HEADERS, ...headers });
  res.end(body);
}

function sendJson(res, status, obj, headers = {}) {
  send(res, status, JSON.stringify(obj), {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers,
  });
}

const maskToken = (p) => p.replace(/[A-Za-z0-9_-]{32}/g, (t) => `${t.slice(0, 4)}…`);

function log(...args) {
  console.log(new Date().toISOString(), ...args);
}

function clientIp(req) {
  if (TRUST_PROXY) {
    const xff = req.headers['x-forwarded-for'];
    if (typeof xff === 'string' && xff) return xff.split(',')[0].trim();
  }
  return req.socket.remoteAddress ?? 'unknown';
}

function readBody(req) {
  return new Promise((resolveBody, reject) => {
    const tooLarge = () => Object.assign(new Error('too_large'), { status: 413 });
    // Boyutu baştan bildirilen büyük istekleri okumadan reddet.
    const declared = Number(req.headers['content-length']);
    if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
      req.resume(); // gövdeyi oku-at; bağlantı sert kesilmesin, istemci 413'ü alsın
      reject(tooLarge());
      return;
    }
    let size = 0;
    let overflow = false;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY_BYTES) overflow = true;
      if (!overflow) chunks.push(c);
    });
    req.on('end', () => (overflow ? reject(tooLarge()) : resolveBody(Buffer.concat(chunks).toString('utf8'))));
    req.on('error', reject);
  });
}

async function readJsonBody(req) {
  const raw = await readBody(req);
  try {
    return JSON.parse(raw || '{}');
  } catch {
    throw Object.assign(new Error('bad_json'), { status: 400 });
  }
}

const isPlainObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);

// ------------------------------------------------------------------ oturum deposu

const sessionPath = (token) => join(SESSIONS_DIR, `${token}.json`);

/** Aynı dosyaya eşzamanlı yazmaları sıraya koyar. */
const locks = new Map();
function withLock(key, fn) {
  const prev = locks.get(key) ?? Promise.resolve();
  const next = prev.then(fn, fn);
  locks.set(
    key,
    next.catch(() => {}).finally(() => {
      if (locks.get(key) === next) locks.delete(key);
    }),
  );
  return next;
}

async function readSession(token) {
  try {
    return JSON.parse(await readFile(sessionPath(token), 'utf8'));
  } catch (e) {
    if (e.code === 'ENOENT') return null;
    throw e;
  }
}

/** Yarım kalan yazma dosyayı bozmasın diye önce geçici dosyaya yazıp yeniden adlandırır. */
async function writeSession(token, record) {
  const target = sessionPath(token);
  const tmp = `${target}.${randomBytes(6).toString('hex')}.tmp`;
  await writeFile(tmp, JSON.stringify(record), { mode: 0o600 });
  await rename(tmp, target);
}

// Basit IP başına saatlik sınır (yalnız link oluşturma için).
const createHits = new Map();
function allowCreate(ip) {
  const now = Date.now();
  const hits = (createHits.get(ip) ?? []).filter((t) => now - t < 3_600_000);
  if (hits.length >= CREATE_LIMIT_PER_HOUR) return false;
  hits.push(now);
  createHits.set(ip, hits);
  return true;
}

async function handleSessions(req, res, parts) {
  // parts: ['api','sessions'] ya da ['api','sessions','<token>']
  if (parts.length === 2) {
    if (req.method !== 'POST') return sendJson(res, 405, { error: 'method_not_allowed' });
    if (!allowCreate(clientIp(req))) return sendJson(res, 429, { error: 'too_many_requests' });
    const body = await readJsonBody(req);
    const data = body.data ?? {};
    if (!isPlainObject(data)) return sendJson(res, 400, { error: 'bad_data' });
    let token;
    do token = randomBytes(24).toString('base64url');
    while (await readSession(token));
    const now = Date.now();
    await writeSession(token, { version: 1, createdAt: now, updatedAt: now, data });
    return sendJson(res, 201, { token, version: 1, updatedAt: now });
  }

  const token = parts[2];
  if (parts.length !== 3 || !TOKEN_RE.test(token)) return sendJson(res, 404, { error: 'not_found' });

  if (req.method === 'GET') {
    const rec = await readSession(token);
    if (!rec) return sendJson(res, 404, { error: 'not_found' });
    return sendJson(res, 200, { data: rec.data, version: rec.version, updatedAt: rec.updatedAt });
  }

  if (req.method === 'PUT') {
    const body = await readJsonBody(req);
    if (!isPlainObject(body.data) || !Number.isInteger(body.baseVersion)) {
      return sendJson(res, 400, { error: 'bad_data' });
    }
    return withLock(token, async () => {
      const rec = await readSession(token);
      if (!rec) return sendJson(res, 404, { error: 'not_found' });
      // İyimser eşzamanlılık: başka bir cihaz araya yazdıysa üstüne yazma, güncel veriyi döndür.
      if (rec.version !== body.baseVersion) {
        return sendJson(res, 409, { error: 'conflict', data: rec.data, version: rec.version, updatedAt: rec.updatedAt });
      }
      const now = Date.now();
      const next = { ...rec, version: rec.version + 1, updatedAt: now, data: body.data };
      await writeSession(token, next);
      return sendJson(res, 200, { version: next.version, updatedAt: now });
    });
  }

  if (req.method === 'DELETE') {
    return withLock(token, async () => {
      await rm(sessionPath(token), { force: true });
      return send(res, 204, '');
    });
  }

  return sendJson(res, 405, { error: 'method_not_allowed' });
}

// ------------------------------------------------------------------ fiyat aracısı

const proxyCache = new Map(); // url -> { at, status, body }

async function cachedFetch(url, ttlMs) {
  const hit = proxyCache.get(url);
  if (hit && Date.now() - hit.at < ttlMs) return hit;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    const r = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0' } });
    const entry = { at: Date.now(), status: r.status, body: await r.text() };
    if (r.ok || r.status === 404) proxyCache.set(url, entry);
    if (proxyCache.size > 500) proxyCache.delete(proxyCache.keys().next().value);
    return entry;
  } finally {
    clearTimeout(timer);
  }
}

async function handleProxy(req, res, parts, url) {
  if (req.method !== 'GET') return sendJson(res, 405, { error: 'method_not_allowed' });
  let upstream;
  let ttl;
  if (parts[2] === 'yahoo' && parts.length === 4 && SYMBOL_RE.test(parts[3])) {
    upstream = `https://query1.finance.yahoo.com/v8/finance/chart/${parts[3]}.IS?range=1y&interval=1d`;
    ttl = 60_000;
  } else if (parts[2] === 'isy' && parts.length === 3) {
    const hisse = url.searchParams.get('hisse') ?? '';
    const start = url.searchParams.get('startdate') ?? '';
    const end = url.searchParams.get('enddate') ?? '';
    if (!SYMBOL_RE.test(hisse) || !DATE_RE.test(start) || !DATE_RE.test(end)) {
      return sendJson(res, 400, { error: 'bad_request' });
    }
    upstream = `https://www.isyatirim.com.tr/_layouts/15/Isyatirim.Website/Common/Data.aspx/HisseTekil?hisse=${hisse}&startdate=${start}&enddate=${end}`;
    ttl = 10 * 60_000;
  } else {
    return sendJson(res, 404, { error: 'not_found' });
  }
  try {
    const r = await cachedFetch(upstream, ttl);
    return send(res, r.status, r.body, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  } catch {
    return sendJson(res, 502, { error: 'upstream_unavailable' });
  }
}

// ------------------------------------------------------------------ statik dosyalar

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.map': 'application/json',
};

async function serveFile(res, file, cacheControl) {
  const info = await stat(file);
  res.writeHead(200, {
    ...SECURITY_HEADERS,
    'Content-Type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
    'Content-Length': info.size,
    'Cache-Control': cacheControl,
  });
  createReadStream(file).pipe(res);
}

async function handleStatic(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method Not Allowed');
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return send(res, 400, 'Bad Request');
  }
  // Dizin dışına çıkma (../) engellenir.
  const file = normalize(join(DIST_DIR, decoded));
  if (file !== DIST_DIR && !file.startsWith(DIST_DIR + sep)) return send(res, 403, 'Forbidden');
  try {
    const info = await stat(file);
    if (info.isFile()) {
      // Adında içerik özeti olan Expo dosyaları değişmez; uzun süre önbelleğe alınabilir.
      const immutable = decoded.startsWith('/_expo/') || decoded.startsWith('/assets/');
      return await serveFile(res, file, immutable ? 'public, max-age=31536000, immutable' : 'no-cache');
    }
  } catch {
    // dosya yok → SPA'ya düş
  }
  if (extname(decoded)) return send(res, 404, 'Not Found');
  return serveFile(res, join(DIST_DIR, 'index.html'), 'no-cache');
}

// ------------------------------------------------------------------ sunucu

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  // Alt yol: /tasarruf → /tasarruf/ yönlendir; önekin dışındaki istekler bu uygulamaya ait değil.
  if (BASE_PATH) {
    if (url.pathname === BASE_PATH) {
      res.writeHead(301, { ...SECURITY_HEADERS, Location: `${BASE_PATH}/${url.search}` });
      return res.end();
    }
    if (!url.pathname.startsWith(`${BASE_PATH}/`)) return send(res, 404, 'Not Found');
    url.pathname = url.pathname.slice(BASE_PATH.length);
  }
  const parts = url.pathname.split('/').filter(Boolean);
  const started = Date.now();
  res.on('finish', () => {
    if (parts[0] === 'api') log(req.method, maskToken(url.pathname), res.statusCode, `${Date.now() - started}ms`);
  });
  try {
    if (parts[0] === 'api') {
      if (parts[1] === 'health') return sendJson(res, 200, { ok: true });
      if (parts[1] === 'sessions') return await handleSessions(req, res, parts);
      if (parts[1] === 'proxy') return await handleProxy(req, res, parts, url);
      return sendJson(res, 404, { error: 'not_found' });
    }
    return await handleStatic(req, res, url.pathname);
  } catch (e) {
    const status = e && typeof e.status === 'number' ? e.status : 500;
    if (status === 500) log('HATA', maskToken(url.pathname), e);
    if (!res.headersSent) sendJson(res, status, { error: status === 500 ? 'internal_error' : e.message });
    else res.end();
  }
});

await mkdir(SESSIONS_DIR, { recursive: true, mode: 0o700 });
server.listen(PORT, HOST, () => {
  log(`Tasarruf Uygulaması sunucusu: http://${HOST}:${PORT}${BASE_PATH}/  (dist: ${DIST_DIR}, veri: ${DATA_DIR})`);
});
