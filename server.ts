import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const MEGAPLAY_ENC_KEY = 'i?LMTAx0Q6,:}50U';
const MEGAPLAY_ENC_IV = "W0;27ToaUpl_P%'c";
const VIDROCK_AES_KEY = Buffer.from(
  '7f3e9c2a8b5d1f4e6a9c3b7d2e5f8a1c4b6d9e2f5a8c1b4d7e9f2a5c8b1d4e7f',
  'hex',
);
const VIDORA_PLAYER_KEY = '3a67e8866ae1d2bb9e81fe7f73315a56eb3bdf5e3e755c7554c8be6910aa6b13';

interface BuzzServerEntry {
  ref: string;
  k?: string;
  name?: string;
  lang?: string | null;
  flag?: string | null;
}

interface BuzzQPayload {
  type?: string;
  id?: string | number;
  s?: number;
  e?: number;
  t?: string;
  ssr?: {
    status?: string;
    more?: boolean;
    servers?: BuzzServerEntry[];
  };
}

export interface ResolvedBackendServer {
  id: string;
  name: string;
  tag: string;
  note: string;
  flagCode: string;
  sources: {
    id: string;
    label: string;
    quality: string;
    kind: 'hls' | 'mp4';
    url: string;
    note?: string;
    serverName: string;
    serverTag: string;
    flagCode: string;
  }[];
  _rawStreamUrl?: string;
}

interface BackendSubtitleTrack {
  id: string;
  language: string;
  langCode: string;
  url: string;
  type: 'vtt' | 'srt';
  flagUrl?: string;
  server: 'stream' | 'opensubtitles';
}

const VIDEO_CACHE_TTL_MS = 4 * 60 * 1000;
const VIDEO_CACHE_MAX_ENTRIES = 64;

interface CachedJsonEntry<T> {
  expiresAt: number;
  data: T;
}

const resolveStreamCache = new Map<string, CachedJsonEntry<{ servers: ResolvedBackendServer[]; subtitles: BackendSubtitleTrack[] }>>();
const animeStreamCache = new Map<string, CachedJsonEntry<{ sources: ResolvedBackendServer['sources']; subtitles: BackendSubtitleTrack[] }>>();

function getCachedEntry<T>(cache: Map<string, CachedJsonEntry<T>>, key: string): T | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.data;
}

function setCachedEntry<T>(cache: Map<string, CachedJsonEntry<T>>, key: string, data: T): void {
  if (cache.size >= VIDEO_CACHE_MAX_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey) cache.delete(oldestKey);
  }
  cache.set(key, { expiresAt: Date.now() + VIDEO_CACHE_TTL_MS, data });
}

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((resolve) => {
      setTimeout(() => resolve(fallback), ms);
    }),
  ]);
}

async function verifyStreamReachable(
  url: string,
  isHls: boolean,
  referer: string,
  origin?: string,
): Promise<boolean> {
  try {
    if (isHls) {
      const headers: Record<string, string> = {
        'User-Agent': BROWSER_UA,
        Referer: referer,
      };
      if (origin) headers.Origin = origin;
      const checkRes = await fetch(url, {
        headers,
        signal: AbortSignal.timeout(3000),
      });
      if (!checkRes.ok) return false;
      const body = await checkRes.text();
      return body.includes('#EXTM3U');
    }

    const checkRes = await fetch(url, {
      headers: {
        'User-Agent': BROWSER_UA,
        Referer: referer,
        Range: 'bytes=0-0',
      },
      signal: AbortSignal.timeout(2800),
    });
    return checkRes.ok || checkRes.status === 206;
  } catch {
    return false;
  }
}

function isAllowedHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

function buildHlsProxyUrl(targetUrl: string, refererUrl: string): string {
  return `/api/streams/hls?url=${encodeURIComponent(targetUrl)}&ref=${encodeURIComponent(refererUrl)}`;
}

function buildSegProxyUrl(targetUrl: string, refererUrl: string): string {
  return `/api/streams/seg?url=${encodeURIComponent(targetUrl)}&ref=${encodeURIComponent(refererUrl)}`;
}

function extractBalancedJsonObject(source: string, markerRegex: RegExp): string | null {
  const match = markerRegex.exec(source);
  if (!match) return null;
  const startIdx = source.indexOf('{', match.index);
  if (startIdx === -1) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = startIdx; i < source.length; i += 1) {
    const ch = source[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        return source.slice(startIdx, i + 1);
      }
    }
  }
  return null;
}

function cleanBuzzServerName(
  rawName: string | undefined,
  rawLang: string | null | undefined,
  idx: number,
): {
  name: string;
  note: string;
  flagCode: string;
} {
  const raw = (rawName || `Server ${idx + 1}`).replace(/^Server\s+/i, '').trim();
  const [codePart, langPart] = raw.split('-');
  const code = (codePart || raw).trim();
  const explicitLang = (rawLang || '').trim();
  const hyphenLang = (langPart || '').trim();
  const lang =
    explicitLang ||
    hyphenLang ||
    (code.toLowerCase() === 'english' ? 'English' : '');

  const lower = lang.toLowerCase();
  let flagCode = 'us';
  if (lower.includes('hindi') || lower.includes('indian')) flagCode = 'in';
  else if (lower.includes('french')) flagCode = 'fr';
  else if (lower.includes('german')) flagCode = 'de';
  else if (lower.includes('spanish') || lower.includes('latino')) flagCode = 'mx';
  else if (lower.includes('russian')) flagCode = 'ru';
  else if (lower.includes('italian')) flagCode = 'it';
  else if (lower.includes('portuguese')) flagCode = 'br';
  else if (lower.includes('arabic')) flagCode = 'sa';
  else if (lower.includes('turkish')) flagCode = 'tr';

  const note = lang
    ? lang.toLowerCase().includes('audio')
      ? lang
      : `${lang} audio`
    : 'Original audio';

  return {
    name: code || `Node ${idx + 1}`,
    note,
    flagCode,
  };
}

async function resolveFromBuzzHost(
  host: string,
  mediaType: 'movie' | 'tv',
  lookupId: string,
  season: number,
  episode: number,
): Promise<ResolvedBackendServer[]> {
  const embedPath =
    mediaType === 'tv'
      ? `/embed/tv/${encodeURIComponent(lookupId)}/${season}/${episode}`
      : `/embed/movie/${encodeURIComponent(lookupId)}`;
  const embedUrl = `${host}${embedPath}`;

  let htmlRes: globalThis.Response;
  try {
    htmlRes = await fetch(embedUrl, {
      headers: {
        'User-Agent': BROWSER_UA,
        Referer: 'https://www.2embed.cc/',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
      signal: AbortSignal.timeout(4000),
    });
  } catch {
    return [];
  }
  if (!htmlRes.ok) return [];
  const rawSetCookie = htmlRes.headers.get('set-cookie') || '';
  const cookiePair = rawSetCookie ? rawSetCookie.split(';')[0] : '';
  const html = await htmlRes.text();

  const qRaw = extractBalancedJsonObject(html, /(?:var|let|const|window\.)\s*Q\s*=\s*\{/);
  if (!qRaw) return [];

  let qData: BuzzQPayload;
  try {
    qData = JSON.parse(qRaw) as BuzzQPayload;
  } catch {
    return [];
  }

  const ssrServers = [...(qData.ssr?.servers || [])];
  const token = qData.t || '';
  const hostPrefix = host.includes('videm') ? 'videm' : 'buzz';

  const resolveSingleBuzzServer = async (
    srv: BuzzServerEntry,
    idx: number,
  ): Promise<ResolvedBackendServer | null> => {
    if (!srv.ref) return null;
    try {
      const playUrl = `${host}/pl/api.php?a=play&ref=${encodeURIComponent(srv.ref)}${
        token ? `&t=${encodeURIComponent(token)}` : ''
      }`;
      const playRes = await fetch(playUrl, {
        headers: {
          'User-Agent': BROWSER_UA,
          Referer: embedUrl,
          'X-Requested-With': 'XMLHttpRequest',
          ...(cookiePair ? { Cookie: cookiePair } : {}),
        },
        signal: AbortSignal.timeout(3500),
      });
      if (!playRes.ok) return null;
      const playJson = (await playRes.json()) as { url?: string; type?: string };
      if (!playJson.url) return null;

      const absStreamUrl = new URL(playJson.url, host).toString();
      const isHls =
        playJson.type === 'hls' ||
        absStreamUrl.includes('.m3u8') ||
        absStreamUrl.includes('/_stream');

      if (!(await verifyStreamReachable(absStreamUrl, isHls, embedUrl))) {
        return null;
      }

      const meta = cleanBuzzServerName(srv.name, srv.lang, idx);
      const tag = `${hostPrefix}-${meta.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${idx}`;
      const proxiedUrl = isHls
        ? buildHlsProxyUrl(absStreamUrl, embedUrl)
        : buildSegProxyUrl(absStreamUrl, embedUrl);

      return {
        id: tag,
        name: meta.name,
        tag,
        note: meta.note,
        flagCode: srv.flag || meta.flagCode,
        _rawStreamUrl: absStreamUrl,
        sources: [
          {
            id: `${tag}-auto`,
            label: `${meta.name} · Auto`,
            quality: 'Auto',
            kind: isHls ? 'hls' : 'mp4',
            url: proxiedUrl,
            note: meta.note,
            serverName: meta.name,
            serverTag: tag,
            flagCode: srv.flag || meta.flagCode,
          },
        ],
      };
    } catch {
      return null;
    }
  };

  // Start resolving SSR servers immediately while fetching any extra sources concurrently
  const ssrPromise = Promise.all(ssrServers.map((srv, idx) => resolveSingleBuzzServer(srv, idx)));

  const extraPromise = (async (): Promise<ResolvedBackendServer[]> => {
    if (ssrServers.length > 0 && !qData.ssr?.more) return [];
    try {
      const qType = qData.type || mediaType;
      const qId = String(qData.id || lookupId);
      const qS = qData.s ?? (mediaType === 'tv' ? season : 0);
      const qE = qData.e ?? (mediaType === 'tv' ? episode : 0);
      const sourcesUrl = `${host}/pl/api.php?a=sources&type=${encodeURIComponent(
        qType,
      )}&id=${encodeURIComponent(qId)}&s=${qS}&e=${qE}${
        token ? `&t=${encodeURIComponent(token)}` : ''
      }&pf=1`;

      const srcRes = await fetch(sourcesUrl, {
        headers: {
          'User-Agent': BROWSER_UA,
          Referer: embedUrl,
          'X-Requested-With': 'XMLHttpRequest',
          ...(cookiePair ? { Cookie: cookiePair } : {}),
        },
        signal: AbortSignal.timeout(3500),
      });
      if (!srcRes.ok) return [];
      const srcJson = (await srcRes.json()) as { servers?: BuzzServerEntry[] };
      const seenKeys = new Set(
        ssrServers.map(
          (s) => `${(s.name || '').trim().toLowerCase()}|${(s.lang || '').trim().toLowerCase()}`,
        ),
      );
      const unseen: BuzzServerEntry[] = [];
      for (const entry of srcJson.servers || []) {
        const key = `${(entry.name || '').trim().toLowerCase()}|${(entry.lang || '').trim().toLowerCase()}`;
        if (entry.ref && !seenKeys.has(key)) {
          seenKeys.add(key);
          unseen.push(entry);
        }
      }
      if (unseen.length === 0) return [];
      const resolvedExtra = await Promise.all(
        unseen.map((srv, idx) => resolveSingleBuzzServer(srv, ssrServers.length + idx)),
      );
      return resolvedExtra.filter((s): s is ResolvedBackendServer => s !== null);
    } catch {
      return [];
    }
  })();

  const [ssrResolved, extraResolved] = await Promise.all([ssrPromise, extraPromise]);
  return [
    ...ssrResolved.filter((s): s is ResolvedBackendServer => s !== null),
    ...extraResolved,
  ];
}

function decryptVidrockUrl(enc: string): string | null {
  try {
    let b64 = enc.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    const buf = Buffer.from(b64, 'base64');
    if (buf.length < 28) return null;
    const iv = buf.subarray(0, 12);
    const tag = buf.subarray(buf.length - 16);
    const ct = buf.subarray(12, buf.length - 16);
    const decipher = crypto.createDecipheriv('aes-256-gcm', VIDROCK_AES_KEY, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

function normalizeFlagCode(rawFlag: string | undefined, language: string): string {
  const f = (rawFlag || '').trim().toLowerCase();
  if (f === 'ind' || f === 'in') return 'in';
  if (f === 'default' || !f) {
    const low = language.toLowerCase();
    if (low.includes('hindi') || low.includes('indian')) return 'in';
    if (low.includes('french')) return 'fr';
    if (low.includes('german')) return 'de';
    if (low.includes('spanish') || low.includes('latino')) return 'mx';
    return 'us';
  }
  return f.slice(0, 2);
}

async function resolveFromVidrock(
  mediaType: 'movie' | 'tv',
  lookupId: string,
  season: number,
  episode: number,
): Promise<ResolvedBackendServer[]> {
  if (!lookupId) return [];
  const apiUrl =
    mediaType === 'tv'
      ? `https://vidrock.net/api/tv/${encodeURIComponent(lookupId)}/${season}/${episode}`
      : `https://vidrock.net/api/movie/${encodeURIComponent(lookupId)}`;
  const referer = 'https://vidrock.net/';

  try {
    const res = await fetch(apiUrl, {
      headers: {
        'User-Agent': BROWSER_UA,
        Referer: referer,
      },
      signal: AbortSignal.timeout(3800),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as Record<
      string,
      { url?: string; language?: string; flag?: string; type?: string }
    >;

    const entries = Object.entries(data || {}).filter(([, val]) => Boolean(val?.url));
    if (entries.length === 0) return [];

    const resolved = await Promise.all(
      entries.map(async ([serverName, entry], idx): Promise<ResolvedBackendServer | null> => {
        if (!entry?.url) return null;
        const rawUrl = decryptVidrockUrl(entry.url);
        if (!rawUrl || !isAllowedHttpUrl(rawUrl)) return null;

        const isHls =
          entry.type === 'hls' || rawUrl.includes('.m3u8') || rawUrl.includes('/hls');
        if (!(await verifyStreamReachable(rawUrl, isHls, referer, 'https://vidrock.net'))) {
          return null;
        }

        const lang = (entry.language || '').trim();
        const note = lang
          ? lang.toLowerCase().includes('audio')
            ? lang
            : `${lang} audio`
          : 'Original audio';
        const flagCode = normalizeFlagCode(entry.flag, lang);
        const tag = `vidrock-${serverName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${idx}`;
        const proxiedUrl = isHls
          ? buildHlsProxyUrl(rawUrl, referer)
          : buildSegProxyUrl(rawUrl, referer);

        return {
          id: tag,
          name: serverName,
          tag,
          note,
          flagCode,
          _rawStreamUrl: rawUrl,
          sources: [
            {
              id: `${tag}-auto`,
              label: `${serverName} · Auto`,
              quality: 'Auto',
              kind: isHls ? 'hls' : 'mp4',
              url: proxiedUrl,
              note,
              serverName,
              serverTag: tag,
              flagCode,
            },
          ],
        };
      }),
    );

    return resolved.filter((s): s is ResolvedBackendServer => s !== null);
  } catch {
    return [];
  }
}

async function resolveFromVidora(
  mediaType: 'movie' | 'tv',
  lookupId: string,
  season: number,
  episode: number,
): Promise<ResolvedBackendServer[]> {
  if (!lookupId) return [];
  const apiUrl =
    mediaType === 'tv'
      ? `https://moviesapi.to/api/vidora/v1/tv/${encodeURIComponent(lookupId)}/${season}/${episode}`
      : `https://moviesapi.to/api/vidora/v1/movie/${encodeURIComponent(lookupId)}`;
  const referer = 'https://moviesapi.to/';

  try {
    const res = await fetch(apiUrl, {
      headers: {
        'User-Agent': BROWSER_UA,
        'x-player-key': VIDORA_PLAYER_KEY,
        Referer: referer,
      },
      signal: AbortSignal.timeout(3800),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      result?: boolean;
      sources?: { file_code?: string; url?: string; source?: string }[];
    };
    if (!data?.result || !data.sources?.length) return [];

    const resolved = await Promise.all(
      data.sources.map(async (src, idx): Promise<ResolvedBackendServer | null> => {
        if (!src?.url || !isAllowedHttpUrl(src.url)) return null;
        const isHls = src.url.includes('.m3u8') || !src.url.includes('.mp4');
        if (!(await verifyStreamReachable(src.url, isHls, referer))) {
          return null;
        }

        const serverName = idx === 0 ? 'Vidora' : `Vidora ${idx + 1}`;
        const tag = `vidora-${idx}`;
        const proxiedUrl = isHls
          ? buildHlsProxyUrl(src.url, referer)
          : buildSegProxyUrl(src.url, referer);

        return {
          id: tag,
          name: serverName,
          tag,
          note: 'English audio',
          flagCode: 'us',
          _rawStreamUrl: src.url,
          sources: [
            {
              id: `${tag}-auto`,
              label: `${serverName} · Auto`,
              quality: 'Auto',
              kind: isHls ? 'hls' : 'mp4',
              url: proxiedUrl,
              note: 'English audio',
              serverName,
              serverTag: tag,
              flagCode: 'us',
            },
          ],
        };
      }),
    );

    return resolved.filter((s): s is ResolvedBackendServer => s !== null);
  } catch {
    return [];
  }
}

const VIDZEE_SERVERS = [
  { sr: 'dcloud', label: 'Cloud' },
  { sr: 'tik', label: 'Tik' },
  { sr: 'v6:English', label: 'VidZee EN' },
  { sr: 'v6:Hindi', label: 'VidZee HI' },
] as const;

async function resolveFromVidzee(
  mediaType: 'movie' | 'tv',
  lookupId: string,
  season: number,
  episode: number,
): Promise<ResolvedBackendServer[]> {
  if (!lookupId) return [];
  const referer = 'https://player.vidzee.wtf/';
  const origin = 'https://player.vidzee.wtf';
  const basePath =
    mediaType === 'tv'
      ? `/streams/tv/${encodeURIComponent(lookupId)}/${season}/${episode}`
      : `/streams/movie/${encodeURIComponent(lookupId)}`;

  const resolved = await Promise.all(
    VIDZEE_SERVERS.map(async (cfg, idx): Promise<ResolvedBackendServer | null> => {
      try {
        const apiUrl = `https://core.vidzee.wtf${basePath}?s=${encodeURIComponent(cfg.sr)}&e=0`;
        const res = await fetch(apiUrl, {
          headers: {
            'User-Agent': BROWSER_UA,
            Referer: referer,
            Origin: origin,
          },
          signal: AbortSignal.timeout(3400),
        });
        if (!res.ok) return null;
        const data = (await res.json()) as {
          url?: string;
          language?: string;
          headers?: Record<string, string>;
        };
        const rawUrl = typeof data?.url === 'string' ? data.url.trim() : '';
        if (!rawUrl || !isAllowedHttpUrl(rawUrl)) return null;

        const isHls = rawUrl.includes('.m3u8') || !rawUrl.includes('.mp4');
        const customReferer = data.headers?.Referer || data.headers?.referer || referer;
        if (!(await verifyStreamReachable(rawUrl, isHls, customReferer, origin))) {
          return null;
        }

        const langRaw = (data.language || '').trim();
        const isAuto = !langRaw || langRaw.toLowerCase() === 'auto' || langRaw.toLowerCase() === 'unknown';
        const note = isAuto
          ? cfg.sr.includes('Hindi')
            ? 'Hindi audio'
            : 'Original audio'
          : langRaw.toLowerCase().includes('audio')
            ? langRaw
            : `${langRaw} audio`;
        const flagCode = normalizeFlagCode(undefined, note);
        const tag = `vidzee-${cfg.sr.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${idx}`;
        const proxiedUrl = isHls
          ? buildHlsProxyUrl(rawUrl, customReferer)
          : buildSegProxyUrl(rawUrl, customReferer);

        return {
          id: tag,
          name: cfg.label,
          tag,
          note,
          flagCode,
          _rawStreamUrl: rawUrl,
          sources: [
            {
              id: `${tag}-auto`,
              label: `${cfg.label} · Auto`,
              quality: 'Auto',
              kind: isHls ? 'hls' : 'mp4',
              url: proxiedUrl,
              note,
              serverName: cfg.label,
              serverTag: tag,
              flagCode,
            },
          ],
        };
      } catch {
        return null;
      }
    }),
  );

  return resolved.filter((s): s is ResolvedBackendServer => s !== null);
}

async function fetchVidoraSubtitles(
  mediaType: 'movie' | 'tv',
  lookupId: string,
  season: number,
  episode: number,
): Promise<BackendSubtitleTrack[]> {
  if (!lookupId) return [];
  const subUrl =
    mediaType === 'tv'
      ? `https://moviesapi.to/api/vidora/v1/subtitles/tv/${encodeURIComponent(lookupId)}/${season}/${episode}`
      : `https://moviesapi.to/api/vidora/v1/subtitles/movie/${encodeURIComponent(lookupId)}`;
  try {
    const res = await fetch(subUrl, {
      headers: {
        'User-Agent': BROWSER_UA,
        'x-player-key': VIDORA_PLAYER_KEY,
        Referer: 'https://moviesapi.to/',
      },
      signal: AbortSignal.timeout(3400),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      result?: boolean;
      tracks?: { language?: string; languageName?: string; label?: string; src?: string }[];
    };
    const tracks: BackendSubtitleTrack[] = [];
    for (const tr of data.tracks || []) {
      if (!tr.src) continue;
      const code = (tr.language || '').trim().toLowerCase();
      const label = (tr.label || tr.languageName || '').trim();
      if (code !== 'en' && code !== 'eng' && !label.toLowerCase().includes('english')) continue;
      const absUrl = new URL(tr.src, 'https://moviesapi.to/api/vidora/').toString();
      tracks.push({
        id: `vidora-sub-${tracks.length}`,
        language: label || 'English',
        langCode: 'en',
        url: buildSegProxyUrl(absUrl, 'https://moviesapi.to/'),
        type: absUrl.toLowerCase().includes('.vtt') ? 'vtt' : 'srt',
        server: 'stream',
      });
    }
    return tracks;
  } catch {
    return [];
  }
}

async function fetchVdrkSubtitles(
  mediaType: 'movie' | 'tv',
  tmdbId: string,
  season: number,
  episode: number,
): Promise<BackendSubtitleTrack[]> {
  if (!tmdbId) return [];
  const url =
    mediaType === 'tv'
      ? `https://sub.vdrk.site/v2/tv/${encodeURIComponent(tmdbId)}/${season}/${episode}`
      : `https://sub.vdrk.site/v2/movie/${encodeURIComponent(tmdbId)}`;
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': BROWSER_UA },
      signal: AbortSignal.timeout(3400),
    });
    if (!res.ok) return [];
    const list = (await res.json()) as { label?: string; file?: string }[];
    const tracks: BackendSubtitleTrack[] = [];
    for (const tr of Array.isArray(list) ? list : []) {
      if (!tr?.file || !isAllowedHttpUrl(tr.file)) continue;
      const label = (tr.label || '').trim();
      if (!label.toLowerCase().includes('english')) continue;
      tracks.push({
        id: `vdrk-sub-${tracks.length}`,
        language: label || 'English',
        langCode: 'en',
        url: tr.file,
        type: tr.file.toLowerCase().includes('.vtt') ? 'vtt' : 'srt',
        server: 'opensubtitles',
      });
    }
    return tracks;
  } catch {
    return [];
  }
}

function decryptMegaplayEnc(enc: string): { file?: string } {
  const key = Buffer.alloc(32);
  Buffer.from(MEGAPLAY_ENC_KEY, 'utf8').copy(key);
  const iv = Buffer.alloc(16);
  Buffer.from(MEGAPLAY_ENC_IV, 'utf8').copy(iv);

  const b64 = enc.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64.padEnd(4 * Math.ceil(b64.length / 4), '=');
  const decipher = crypto.createDecipheriv('aes-256-cbc', key, iv);
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(padded, 'base64')),
    decipher.final(),
  ]).toString('utf8');
  return JSON.parse(decrypted) as { file?: string };
}

function rewriteM3u8Manifest(manifest: string, baseUrl: string, refererUrl: string): string {
  const base = new URL(baseUrl);
  const lines = manifest.split(/\r?\n/);
  const out: string[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      out.push(line);
      continue;
    }

    if (trimmed.startsWith('#')) {
      const isPlaylistTag =
        trimmed.startsWith('#EXT-X-MEDIA:') ||
        trimmed.startsWith('#EXT-X-I-FRAME-STREAM-INF:');
      const rewrittenTag = line.replace(/URI="([^"]+)"/g, (_match, rawUri: string) => {
        try {
          const abs = new URL(rawUri, base).toString();
          const proxied =
            isPlaylistTag || abs.includes('.m3u8')
              ? buildHlsProxyUrl(abs, refererUrl)
              : buildSegProxyUrl(abs, refererUrl);
          return `URI="${proxied}"`;
        } catch {
          return `URI="${rawUri}"`;
        }
      });
      out.push(rewrittenTag);
      continue;
    }

    try {
      const abs = new URL(trimmed, base).toString();
      const prevLine = i > 0 ? lines[i - 1].trim() : '';
      const isChildPlaylist =
        prevLine.startsWith('#EXT-X-STREAM-INF') ||
        abs.includes('.m3u8') ||
        abs.includes('/_stream');

      out.push(
        isChildPlaylist
          ? buildHlsProxyUrl(abs, refererUrl)
          : buildSegProxyUrl(abs, refererUrl),
      );
    } catch {
      out.push(line);
    }
  }

  return out.join('\n');
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  // Resolve Movie / TV direct HLS servers
  app.get('/api/streams/resolve', async (req: Request, res: Response) => {
    try {
      const type = String(req.query.type || 'movie') === 'tv' ? 'tv' : 'movie';
      const tmdbId = String(req.query.tmdbId || '').trim();
      const imdbId = String(req.query.imdbId || '').trim();
      const season = Number(req.query.season || 1) || 1;
      const episode = Number(req.query.episode || 1) || 1;

      if (!tmdbId && !imdbId) {
        res.status(400).json({ error: 'Missing tmdbId or imdbId', servers: [] });
        return;
      }

      const cacheKey = `${type}:${tmdbId}:${imdbId}:${season}:${episode}`;
      const cached = getCachedEntry(resolveStreamCache, cacheKey);
      if (cached) {
        res.json(cached);
        return;
      }

      const idCandidates = [tmdbId, imdbId].filter(Boolean);
      const primaryId = idCandidates[0];

      const tryBuzzWithFallback = async (): Promise<ResolvedBackendServer[]> => {
        for (const lookupId of idCandidates) {
          const primary = await resolveFromBuzzHost('https://vidsrc.buzz', type, lookupId, season, episode);
          if (primary.length > 0) return primary;
        }
        // Only query videm.buzz mirror if vidsrc.buzz returned empty
        for (const lookupId of idCandidates) {
          const mirror = await resolveFromBuzzHost('https://videm.buzz', type, lookupId, season, episode);
          if (mirror.length > 0) return mirror;
        }
        return [];
      };

      const [vidrockList, vidoraList, vidzeeList, buzzList, vidoraSubs, vdrkSubs] =
        await Promise.all([
          withTimeout(resolveFromVidrock(type, primaryId, season, episode), 4800, []),
          withTimeout(resolveFromVidora(type, primaryId, season, episode), 4500, []),
          withTimeout(resolveFromVidzee(type, primaryId, season, episode), 4800, []),
          withTimeout(tryBuzzWithFallback(), 5200, []),
          withTimeout(fetchVidoraSubtitles(type, primaryId, season, episode), 3800, []),
          withTimeout(fetchVdrkSubtitles(type, tmdbId || primaryId, season, episode), 3800, []),
        ]);

      const rawServers: ResolvedBackendServer[] = [
        ...vidrockList,
        ...vidzeeList,
        ...vidoraList,
        ...buzzList,
      ];

      // Deduplicate servers with identical upstream URLs
      const seenStreamUrls = new Set<string>();
      const servers: ResolvedBackendServer[] = [];
      for (const srv of rawServers) {
        const rawUrl = srv._rawStreamUrl || srv.sources[0]?.url || srv.id;
        if (seenStreamUrls.has(rawUrl)) continue;
        seenStreamUrls.add(rawUrl);
        const { _rawStreamUrl: _unused, ...cleanSrv } = srv;
        servers.push(cleanSrv);
      }

      // Prioritize English first, then Original/untagged, then dubbed languages.
      // Within the same language tier, prefer HLS (universal compatibility) over MKV/MP4.
      const languageTier = (srv: ResolvedBackendServer) => {
        const note = srv.note.toLowerCase();
        const name = srv.name.toLowerCase();
        if (note.includes('english') || name === 'english') return 0;
        if (note.includes('original') && srv.flagCode === 'us') return 1;
        return 2;
      };

      servers.sort((a, b) => {
        const tierDiff = languageTier(a) - languageTier(b);
        if (tierDiff !== 0) return tierDiff;
        const aHls = a.sources[0]?.kind === 'hls' ? 0 : 1;
        const bHls = b.sources[0]?.kind === 'hls' ? 0 : 1;
        return aHls - bHls;
      });

      const subSeen = new Set<string>();
      const subtitles: BackendSubtitleTrack[] = [];
      for (const sub of [...vidoraSubs, ...vdrkSubs]) {
        if (!sub.url || subSeen.has(sub.url)) continue;
        subSeen.add(sub.url);
        subtitles.push(sub);
      }

      const payload = { servers, subtitles };
      if (servers.length > 0) {
        setCachedEntry(resolveStreamCache, cacheKey, payload);
      }
      res.json(payload);
    } catch (err) {
      res.status(500).json({
        error: (err as Error)?.message || 'Failed to resolve stream',
        servers: [],
        subtitles: [],
      });
    }
  });

  // Resolve Anime direct HLS streams via anime.vidy.st + megaplay.buzz / vidtube.site AES decrypt
  app.get('/api/streams/anime', async (req: Request, res: Response) => {
    try {
      const serverIds = String(req.query.serverIds || '').trim();
      const audio = String(req.query.audio || 'sub').toLowerCase() === 'dub' ? 'dub' : 'sub';

      if (!serverIds) {
        res.json({ sources: [], subtitles: [] });
        return;
      }

      const cacheKey = `${serverIds}:${audio}`;
      const cached = getCachedEntry(animeStreamCache, cacheKey);
      if (cached) {
        res.json(cached);
        return;
      }

      const srvRes = await fetch(
        `https://anime.vidy.st/api/servers?ids=${encodeURIComponent(serverIds)}`,
        { signal: AbortSignal.timeout(4000) },
      );
      if (!srvRes.ok) {
        res.json({ sources: [], subtitles: [] });
        return;
      }

      const srvJson = (await srvRes.json()) as {
        results?: { type?: string; link_id?: string; name?: string; serverName?: string }[];
      };

      const allEntries = (srvJson.results || []).filter((r) => Boolean(r.link_id));
      const matching = allEntries.filter(
        (r) => !r.type || r.type.toLowerCase() === audio,
      );
      const candidates = matching.length > 0 ? matching : allEntries;

      const sources: ResolvedBackendServer['sources'] = [];
      const subtitles: BackendSubtitleTrack[] = [];

      const settled = await Promise.all(
        candidates.slice(0, 8).map(async (entry, i) => {
          if (!entry.link_id) return null;
          try {
            const stRes = await fetch(
              `https://anime.vidy.st/api/stream?id=${encodeURIComponent(entry.link_id)}`,
              { signal: AbortSignal.timeout(4000) },
            );
            if (!stRes.ok) return null;
            const stJson = (await stRes.json()) as { results?: { url?: string | null } };
            const embedUrl = stJson.results?.url;
            if (!embedUrl) return null;

            const srvLabel = entry.name || entry.serverName || `Server ${i + 1}`;
            const tag = `anime-${srvLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${i}`;

            if (embedUrl.includes('.m3u8') || embedUrl.includes('.mp4')) {
              const isHls = embedUrl.includes('.m3u8');
              if (!(await verifyStreamReachable(embedUrl, isHls, 'https://anime.vidy.st/'))) {
                return null;
              }
              return {
                rawUrl: embedUrl,
                source: {
                  id: tag,
                  label: `${srvLabel} (${audio.toUpperCase()})`,
                  quality: 'Auto',
                  kind: isHls ? ('hls' as const) : ('mp4' as const),
                  url: isHls
                    ? buildHlsProxyUrl(embedUrl, 'https://anime.vidy.st/')
                    : buildSegProxyUrl(embedUrl, 'https://anime.vidy.st/'),
                  note: `${audio.toUpperCase()} audio`,
                  serverName: srvLabel,
                  serverTag: tag,
                  flagCode: 'us',
                },
                tracks: [] as BackendSubtitleTrack[],
              };
            }

            if (
              embedUrl.includes('megaplay') ||
              embedUrl.includes('vidtube') ||
              embedUrl.includes('/stream/')
            ) {
              const mpHtmlRes = await fetch(embedUrl, {
                headers: {
                  'User-Agent': BROWSER_UA,
                  Referer: 'https://anime.vidy.st/',
                },
                signal: AbortSignal.timeout(4000),
              });
              if (!mpHtmlRes.ok) return null;
              const mpHtml = await mpHtmlRes.text();
              const idMatch = mpHtml.match(/data-id=["']([^"']+)["']/);
              if (!idMatch?.[1]) return null;

              const origin = new URL(embedUrl).origin;
              const srcRes = await fetch(
                `${origin}/stream/getSources?id=${encodeURIComponent(idMatch[1])}`,
                {
                  headers: {
                    'User-Agent': BROWSER_UA,
                    'X-Requested-With': 'XMLHttpRequest',
                    Referer: embedUrl,
                  },
                  signal: AbortSignal.timeout(4000),
                },
              );
              if (!srcRes.ok) return null;
              const srcData = (await srcRes.json()) as {
                enc?: string;
                sources?: { file?: string }[];
                tracks?: { file?: string; label?: string; kind?: string }[];
              };

              let masterUrl = srcData.sources?.[0]?.file || '';
              if (!masterUrl && srcData.enc) {
                try {
                  const decoded = decryptMegaplayEnc(srcData.enc);
                  if (decoded.file) masterUrl = decoded.file;
                } catch {
                  // Ignore decrypt failure
                }
              }

              if (masterUrl && isAllowedHttpUrl(masterUrl)) {
                const referer = `${origin}/`;
                if (!(await verifyStreamReachable(masterUrl, true, referer))) {
                  return null;
                }
                const tracks: BackendSubtitleTrack[] = [];
                for (const tr of srcData.tracks || []) {
                  if (!tr.file || tr.kind === 'thumbnails') continue;
                  const lang = tr.label || 'English';
                  tracks.push({
                    id: `mp-sub-${i}-${tracks.length}`,
                    language: lang,
                    langCode: lang.slice(0, 2).toLowerCase(),
                    url: tr.file,
                    type: tr.file.toLowerCase().includes('.vtt') ? 'vtt' : 'srt',
                    server: 'stream',
                  });
                }
                return {
                  rawUrl: masterUrl,
                  source: {
                    id: tag,
                    label: `${srvLabel} (${audio.toUpperCase()})`,
                    quality: '1080p',
                    kind: 'hls' as const,
                    url: buildHlsProxyUrl(masterUrl, referer),
                    note: `${audio.toUpperCase()} audio`,
                    serverName: srvLabel,
                    serverTag: tag,
                    flagCode: 'us',
                  },
                  tracks,
                };
              }
            }
          } catch {
            // Try next anime server
          }
          return null;
        }),
      );

      const seenAnimeUrls = new Set<string>();
      for (const entry of settled) {
        if (!entry) continue;
        if (!seenAnimeUrls.has(entry.rawUrl)) {
          seenAnimeUrls.add(entry.rawUrl);
          sources.push(entry.source);
        }
        if (subtitles.length === 0 && entry.tracks.length > 0) {
          subtitles.push(...entry.tracks);
        }
      }

      const payload = { sources, subtitles };
      if (sources.length > 0) {
        setCachedEntry(animeStreamCache, cacheKey, payload);
      }
      res.json(payload);
    } catch (err) {
      res.status(500).json({
        error: (err as Error)?.message || 'Failed to resolve anime stream',
        sources: [],
        subtitles: [],
      });
    }
  });

  // HLS Playlist Proxy (rewrites relative & external segment/child playlist URIs)
  app.get('/api/streams/hls', async (req: Request, res: Response) => {
    try {
      const targetUrl = String(req.query.url || '');
      const ref = String(req.query.ref || '');
      if (!isAllowedHttpUrl(targetUrl)) {
        res.status(400).send('Invalid URL');
        return;
      }

      const refUrl = isAllowedHttpUrl(ref) ? ref : new URL(targetUrl).origin + '/';
      const upstream = await fetch(targetUrl, {
        headers: {
          'User-Agent': BROWSER_UA,
          Referer: refUrl,
          Origin: new URL(refUrl).origin,
        },
        signal: AbortSignal.timeout(12000),
      });

      if (!upstream.ok) {
        res.status(upstream.status).send(`Upstream HTTP ${upstream.status}`);
        return;
      }

      const manifest = await upstream.text();
      const rewritten = rewriteM3u8Manifest(manifest, upstream.url || targetUrl, refUrl);

      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(rewritten);
    } catch (err) {
      res.status(502).send((err as Error)?.message || 'HLS proxy failed');
    }
  });

  // Segment & Binary Media Proxy
  app.get('/api/streams/seg', async (req: Request, res: Response) => {
    try {
      const targetUrl = String(req.query.url || '');
      const ref = String(req.query.ref || '');
      if (!isAllowedHttpUrl(targetUrl)) {
        res.status(400).send('Invalid URL');
        return;
      }

      const refUrl = isAllowedHttpUrl(ref) ? ref : new URL(targetUrl).origin + '/';
      const reqHeaders: Record<string, string> = {
        'User-Agent': BROWSER_UA,
        Referer: refUrl,
        Origin: new URL(refUrl).origin,
      };
      if (typeof req.headers.range === 'string') {
        reqHeaders.Range = req.headers.range;
      }

      const upstream = await fetch(targetUrl, {
        headers: reqHeaders,
        signal: AbortSignal.timeout(20000),
      });

      if (!upstream.ok && upstream.status !== 206) {
        res.status(upstream.status).send(`Segment HTTP ${upstream.status}`);
        return;
      }

      const needsStrip = /ibyteimg\.com|tiktokcdn\.com|ipstatp\.com|yoot\.akirax\.buzz/i.test(
        targetUrl,
      );

      res.status(upstream.status);
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cache-Control', 'public, max-age=300');

      const ct = upstream.headers.get('content-type') || '';
      // vidsrc.buzz & anime CDNs disguise MPEG-TS segments with .jpg / image/* headers
      const finalCt =
        needsStrip || ct.startsWith('image/') || targetUrl.includes('.jpg')
          ? 'video/mp2t'
          : ct || 'application/octet-stream';
      res.setHeader('Content-Type', finalCt);

      if (needsStrip) {
        const rawBuf = Buffer.from(await upstream.arrayBuffer());
        const outBuf = rawBuf.length > 252 ? rawBuf.subarray(252) : rawBuf;
        res.setHeader('Content-Length', String(outBuf.length));
        res.send(outBuf);
        return;
      }

      const cl = upstream.headers.get('content-length');
      if (cl) res.setHeader('Content-Length', cl);
      const cr = upstream.headers.get('content-range');
      if (cr) res.setHeader('Content-Range', cr);
      const ar = upstream.headers.get('accept-ranges');
      if (ar) res.setHeader('Accept-Ranges', ar);

      if (!upstream.body) {
        res.end();
        return;
      }

      const nodeStream = Readable.fromWeb(
        upstream.body as unknown as Parameters<typeof Readable.fromWeb>[0],
      );
      nodeStream.on('error', () => {
        if (!res.headersSent) res.status(502);
        res.end();
      });
      res.on('close', () => {
        nodeStream.destroy();
      });
      nodeStream.pipe(res);
    } catch (err) {
      if (!res.headersSent) {
        res.status(502).send((err as Error)?.message || 'Segment proxy failed');
      }
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`ShaniFlix server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
