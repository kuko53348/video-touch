// data/downloader.js — paste a YouTube link, pick a format, download it.
//
// The native half is the NewPipe plugin (framework template): `info`
// resolves metadata plus the downloadable streams, `downloadUrl` saves one
// chosen stream with dlProgress events, `cancel` disconnects it and
// `publish` copies a finished file into the public Downloads folder. This
// module owns the queue state the screens render: several downloads run in
// parallel, each with percent, measured speed and ETA.

import { getData, saveData } from 'flet-box';
import { newPipe, fileSrc } from './native.js';
import { autoRetryNow, concurrencyNow, speedLimitBytes } from './downloadPrefs.js';

const KEY = 'vt.downloads.v1';

export const formatBytes = (bytes) => {
  const value = Number(bytes);
  if (!Number.isFinite(value) || value <= 0) return 'tamaño desconocido';
  if (value >= 1048576) return `${(value / 1048576).toFixed(1)} MB`;
  if (value >= 1024) return `${Math.round(value / 1024)} KB`;
  return `${Math.round(value)} B`;
};

export const formatDuration = (seconds) => {
  const total = Math.round(Number(seconds) || 0);
  if (!total || total < 0) return '';
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = h ? String(m).padStart(2, '0') : String(m);
  return `${h ? `${h}:` : ''}${mm}:${String(s).padStart(2, '0')}`;
};

export const sanitizeFileName = (title) =>
  String(title || 'video')
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 90) || 'video';

/** The 11-char YouTube id inside any common link shape, or null. */
export const parseYouTubeId = (input) => {
  const text = String(input || '').trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(text)) return text;
  const patterns = [
    /[?&]v=([A-Za-z0-9_-]{11})/,
    /youtu\.be\/([A-Za-z0-9_-]{11})/,
    /\/(?:shorts|live|embed|v)\/([A-Za-z0-9_-]{11})/,
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) return match[1];
  }
  return null;
};

const extFor = (mime, kind) => {
  const type = String(mime || '');
  if (kind === 'audio') {
    if (type.includes('mpeg')) return 'mp3';
    if (type.includes('ogg') || type.includes('opus')) return 'ogg';
    if (type.includes('webm')) return 'webm';
    return 'm4a';
  }
  return type.includes('webm') ? 'webm' : 'mp4';
};

/**
 * Size to download: the site's own byte count when it gave one, otherwise an
 * estimate from the stream bitrate and the video duration (YouTube leaves
 * `filesize` out of many adaptive formats). Every format row shows a number.
 */
const estimateSize = (stream, duration) => {
  if (Number(stream?.size) > 0) return { size: Number(stream.size), approx: false };
  const kbps = Number(stream?.bitrate) || 0;
  const secs = Number(duration) || 0;
  if (kbps > 0 && secs > 0) return { size: Math.round((kbps * 1000 * secs) / 8), approx: true };
  return { size: null, approx: false };
};

const sizeLabel = (stream, duration) => {
  const { size, approx } = estimateSize(stream, duration);
  return size ? ` · ${approx ? '~' : ''}${formatBytes(size)}` : '';
};

/**
 * Normalizes a native `info` payload into the choices a person picks from:
 * audio streams (best bitrate first, a few at most) and muxed video streams
 * (one per resolution, best first). Adaptive video-only streams never reach
 * the UI — they cannot be saved as a single playable file.
 */
export const formatChoicesOf = (info, options = {}) => {
  const duration = Number(info.duration) || 0;
  const dedupeBy = (keyOf) => (list) => {
    const seen = new Set();
    return list.filter((item) => {
      const key = keyOf(item);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  };
  const audioOptions = dedupeBy((s) => `${s.format}/${s.bitrate}`)(
    [...(info.audioStreams || [])].sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0)),
  ).map((stream) => {
    const { size, approx } = estimateSize(stream, duration);
    return {
      kind: 'audio',
      label: `Audio ${String(stream.format || '').toUpperCase()} · ${stream.bitrate || '?'} kbps${size ? ` · ${approx ? '~' : ''}${formatBytes(size)}` : ''}`,
      url: stream.url,
      mime: stream.mime,
      ytFormatId: stream.ytFormatId || null,
      size,
    };
  });
  const bestByResolution = new Map();
  for (const stream of info.videoStreams || []) {
    const label = stream.resolution || (stream.height ? `${stream.height}p` : '');
    if (!label) continue;
    const current = bestByResolution.get(label);
    if (!current || (stream.bitrate || 0) > (current.bitrate || 0)) {
      bestByResolution.set(label, stream);
    }
  }
  // Every single-file stream the site offers (no cap): one row per resolution.
  /** @type {Array<Record<string, any>>} */
  const videoOptions = [...bestByResolution.values()]
    .sort((a, b) => (b.height || 0) - (a.height || 0))
    .map((stream) => {
      const { size, approx } = estimateSize(stream, duration);
      return {
        kind: 'video',
        label: `${stream.resolution || `${stream.height}p`} con sonido · ${String(stream.format || '').toUpperCase()}${stream.fps ? ` · ${stream.fps} fps` : ''}${size ? ` · ${approx ? '~' : ''}${formatBytes(size)}` : ''}`,
        url: stream.url,
        mime: stream.mime,
        ytFormatId: stream.ytFormatId || null,
        ytPair: null,
        size,
      };
    });
  // HD path: a video-only MP4 stream paired with the best MP4 audio stream.
  // The native mux() merges both into one playable MP4; WebM/VP9 pairs are
  // not offered because MediaMuxer's MP4 muxer cannot carry them. With
  // canMerge (native yt-dlp / the web engine's ffmpeg) the same pairing is
  // offered for every resolution the site separates, not only ≥720p, so a
  // YouTube link with no muxed streams still has video with sound.
  const bestAudioMp4 = [...(info.audioStreams || [])]
    .filter((stream) => String(stream.mime || '').includes('mp4') && stream.url)
    .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0))[0];
  /** @type {Array<Record<string, any>>} */
  const hdOptions = [];
  if (bestAudioMp4) {
    const bestByRes = new Map();
    for (const stream of info.videoOnlyStreams || []) {
      if (!String(stream.mime || '').includes('mp4') || !stream.url) continue;
      if ((stream.height || 0) <= 0) continue;
      if (!options.canMerge && (stream.height || 0) < 720) continue;
      const label = stream.resolution || `${stream.height}p`;
      const current = bestByRes.get(label);
      if (!current || (stream.bitrate || 0) > (current.bitrate || 0)) bestByRes.set(label, stream);
    }
    const muxedHeights = new Set(
      (info.videoStreams || []).map((stream) => stream.resolution || (stream.height ? `${stream.height}p` : '')),
    );
    const audioEstimate = estimateSize(bestAudioMp4, duration);
    for (const stream of [...bestByRes.values()].sort((a, b) => (b.height || 0) - (a.height || 0))) {
      const label = stream.resolution || `${stream.height}p`;
      const videoEstimate = estimateSize(stream, duration);
      const totalSize =
        videoEstimate.size && audioEstimate.size ? videoEstimate.size + audioEstimate.size : null;
      const approx = videoEstimate.approx || audioEstimate.approx;
      const sizeText = totalSize ? ` · ${approx ? '~' : ''}${formatBytes(totalSize)}` : '';
      const ytPair = stream.ytFormatId && bestAudioMp4.ytFormatId ? `${stream.ytFormatId}+${bestAudioMp4.ytFormatId}` : null;
      if ((stream.height || 0) < 720) {
        // Below HD: only when the site has no muxed file for that resolution.
        if (muxedHeights.has(label) || !ytPair) continue;
        videoOptions.push({
          kind: 'hd',
          label: `${label} con sonido · MP4${sizeText}`,
          url: stream.url,
          mime: 'video/mp4',
          videoStream: stream,
          audioStream: bestAudioMp4,
          ytFormatId: stream.ytFormatId || null,
          ytPair,
          size: totalSize,
        });
        continue;
      }
      hdOptions.push({
        kind: 'hd',
        label: `HD ${label} · MP4${sizeText}`,
        videoStream: stream,
        audioStream: bestAudioMp4,
        ytPair,
        size: totalSize,
      });
    }
  }
  // MP3 path — the audio format people actually want for music, and the one
  // Snaptube's users reach for first. It is a real conversion (yt-dlp -x with
  // the bundled ffmpeg), not the raw m4a/opus stream, so the saved file opens
  // in any player. Only the native plugin can convert: the web list keeps the
  // original streams. sourceUrl is the page yt-dlp downloads from; without it
  // there is nothing to ask for.
  const mp3Choices = [];
  if (options.canMp3 && info.sourceUrl) {
    for (const kbps of [320, 128]) {
      const estimated =
        Number(info.duration) > 0 ? Math.round(((kbps * 1000) / 8) * Number(info.duration)) : null;
      mp3Choices.push({
        kind: 'audio',
        audioFormat: 'mp3',
        audioQuality: `${kbps}K`,
        label: `MP3 · ${kbps} kbps${estimated ? ` · ~${formatBytes(estimated)}` : ''}`,
        hint: 'Se convierte a MP3 al terminar; se abre en cualquier reproductor.',
        url: info.sourceUrl,
        mime: 'audio/mpeg',
        size: estimated,
      });
    }
  }
  return { ...info, audioOptions, videoOptions, hdOptions, mp3Options: mp3Choices };
};

const loadState = () => {
  let stored = {};
  try {
    stored = getData(KEY) || {};
  } catch {
    stored = {};
  }
  const entries = (Array.isArray(stored.entries) ? stored.entries : []).map((entry) => {
    // A download left "downloading" (or paused) when the app closed was
    // interrupted by whoever killed the process; say so instead of spinning.
    // One left "queued" was waiting its turn: it keeps its place and starts
    // again by itself when the app opens (see the end of this file).
    const restored = entry.status === 'downloading' || entry.status === 'paused'
      ? { ...entry, status: 'error', error: 'Se interrumpió al cerrar la app. Reinténtala.' }
      : { ...entry, priority: Number(entry.priority) || 0, attempts: Number(entry.attempts) || 0 };
    return restored.publishing
      ? { ...restored, publishing: false, publishError: restored.publishError || 'El guardado se interrumpió al cerrar la app.' }
      : restored;
  });
  return { entries, queuePaused: Boolean(stored.queuePaused) };
};

let state = loadState();
const listeners = new Set();
const publishRequests = new Map();
const speeds = new Map();
const cancelled = new Set();
// Paused transfers: the reader waits before taking more bytes, so the same
// connection continues where it stopped (nothing is restarted).
const pausedIds = new Set();
const pauseWaiters = new Map();
const setPaused = (id, value) => {
  if (value) {
    pausedIds.add(id);
    return;
  }
  pausedIds.delete (id);
  const wake = pauseWaiters.get(id);
  pauseWaiters.delete (id);
  wake?. ();
};
const waitWhilePaused = async(id) => {
  while (pausedIds.has(id)) {
    await new Promise((resolve) => pauseWaiters.set(id, resolve));
  }
};
let progressWired = false;

const commit = () => {
  try {
    saveData(KEY, state);
  } catch {
    // Storage unavailable (private mode): the queue still works in-session.
  }
  for (const listener of [...listeners]) listener(state);
};

const patchEntry = (id, patch) => {
  state = {
    ...state,
    entries: state.entries.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry)),
  };
  commit();
};

/** Several entries in one commit: the queue reorder repaints once. */
const patchEntries = (patches) => {
  const byId = new Map(patches.map(([id, patch]) => [id, patch]));
  state = {
    ...state,
    entries: state.entries.map((entry) => (byId.has(entry.id) ? { ...entry, ...byId.get(entry.id) } : entry)),
  };
  commit();
};

const entryId = () => `dl_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

// Web path: without the native plugin (browser, iOS shell) the same choices
// come from public Piped/Invidious instances over plain HTTPS. They are
// volunteers' servers and come and go, so several are tried in order and the
// first that answers with video data wins; when none does, analyze() says so
// plainly instead of pretending. api.piped.private.coffee answered first in
// the probes that introduced this list (2026-12-15).
const WEB_PIPED = ['https://api.piped.private.coffee', 'https://pipedapi.kavin.rocks', 'https://pipedapi.reallyaweso.me'];
const WEB_INVIDIOUS = [
  'https://inv.nadeko.net',
  'https://yewtu.be',
  'https://inv.riverside.rocks',
  'https://invidious.privacyredirect.com',
  'https://vid.puffyan.us',
];

const fetchJson = async(url, timeoutMs = 12000) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`http ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
};

// Web engine: on the web the browser cannot run yt-dlp, so a local Node
// server (`scripts/engine.mjs`, `npm run engine`) does the extraction with
// the yt-dlp installed on the machine — the same role Box Music's engine has.
// It is preferred whenever it answers; the public Piped/Invidious list stays
// as the fallback for a web build with no engine running.
const ENGINE_KEY = 'vt.engine.v1';
const DEFAULT_ENGINE = 'http://127.0.0.1:8787';
const WATCH_URL = (id) => `https://www.youtube.com/watch?v=${id}`;

export const engineBase = () => {
  try {
    const stored = getData(ENGINE_KEY);
    if (stored && typeof stored.url === 'string' && stored.url.trim()) {
      return stored.url.trim().replace(/\/+$/, '');
    }
  } catch {
    // Storage unavailable: default URL.
  }
  return DEFAULT_ENGINE;
};

export const setEngineBase = (url) => {
  try {
    saveData(ENGINE_KEY, { url: String(url || '').trim().replace(/\/+$/, '') });
  } catch {
    // Storage unavailable: this session keeps the default.
  }
  engineUp = null;
  engineCheckedAt = 0;
};

let engineUp = null;
let engineCheckedAt = 0;

/** Cached 20 s: a dead engine must not cost every action a timeout. */
export const engineHealth = async(force = false) => {
  if (!force && engineUp !== null && Date.now() - engineCheckedAt < 20000) return engineUp;
  engineCheckedAt = Date.now();
  try {
    const data = await fetchJson(`${engineBase()}/api/health`, 2500);
    engineUp = Boolean(data?.ok);
  } catch {
    engineUp = false;
  }
  return engineUp;
};

const engineJson = async(pathAndQuery, timeoutMs = 90000) => {
  const data = await fetchJson(`${engineBase()}${pathAndQuery}`, timeoutMs);
  if (data && data.ok === false) throw new Error(data.error || 'el motor no respondió');
  return data;
};

/** A link that is a list (playlist, channel, album, set) rather than one video. */
export const looksLikePlaylist = (text) =>
  /[?&]list=|\/playlist|\/sets\/|\/album\/|\/channel\/|\/@|\/c\/|\/user\/|\/feed\//i.test(String(text || ''));

/** Best single file that already carries picture and sound (for the player). */
// A URL a media element can really stream: an HLS/DASH manifest is a
// playlist, not a file, and handing one to <video> or to the native mux fails
// after the reader waited for a download.
const isDirect = (stream) => Boolean(stream?.url) && !/manifest|m3u8|hls_|dash_/i.test(String(stream.url));
// What this WebView decodes best first: MP4/M4A/AAC over WebM/Opus/OGG.
const mimeRank = (stream) => {
  const mime = String(stream?.mime || '').toLowerCase();
  return /mp4|m4a|aac/.test(mime) ? 2 : /webm|opus|ogg/.test(mime) ? 1 : 0;
};
const bestMuxed = (info) => {
  const videos = Array.isArray(info?.videoStreams) ? [...info.videoStreams] : [];
  videos.sort((a, b) => (Number(b.height) || 0) - (Number(a.height) || 0));
  return videos.find(isDirect) || null;
};
const bestVideoOnly = (info) => {
  const videos = (Array.isArray(info?.videoOnlyStreams) ? [...info.videoOnlyStreams] : [])
    .filter((stream) => isDirect(stream) && Number(stream.height) > 0)
    .sort((a, b) => mimeRank(b) - mimeRank(a) || (Number(b.height) || 0) - (Number(a.height) || 0));
  // Instant playback, not a download: the old player never went above a
  // muxed 720p either. High streams are heavy to fetch and many WebViews
  // cannot decode them (measured: itag 400 1440p and itag 298 720p60 ->
  // Format error on the owner's phone). Keep the best under 480, else the
  // smallest one there is.
  const light = videos.filter((stream) => Number(stream.height) <= 480);
  return light[0] || videos[videos.length - 1] || null;
};
const bestAudioStream = (info) =>
  (Array.isArray(info?.audioStreams) ? [...info.audioStreams] : [])
    .filter(isDirect)
    .sort((a, b) => mimeRank(b) - mimeRank(a) || (Number(b.bitrate) || 0) - (Number(a.bitrate) || 0))[0] || null;
// One extraction per video at a time: when a video opens, the player and the
// suggestion list ask NewPipe for the same info at once, and two parallel
// extractions are slower than one. A rejected extraction is dropped so a
// retry really retries.
const infoFlights = new Map();
const sharedInfo = (plugin, id) => {
  const key = String(id);
  const cached = infoFlights.get(key);
  if (cached && Date.now() - cached.at < 90000) return cached.promise;
  const entry = { at: Date.now(), promise: plugin.info({ id }) };
  entry.promise.catch (() => {
    if (infoFlights.get(key) === entry) infoFlights.delete (key);
  });
  infoFlights.set(key, entry);
  return entry.promise;
};
const browserCanPlay = (mime) => {
  const type = String(mime || '');
  if (!type || typeof document === 'undefined') return true;
  return Boolean(document.createElement(/^audio/i.test(type) ? 'audio' : 'video').canPlayType(type));
};
// One line of the real reason, from a wall of yt-dlp output.
const shortError = (error, max = 160) => {
  const lines = String(error?.message || error || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  const message = ([...lines].reverse().find((line) => /^ERROR:/i.test(line)) || lines[lines.length - 1] || '').replace(/^ERROR:\s*/i, '');
  return message.length > max ? `${message.slice(0, max)}…` : message;
};

const bestThumbOf = (thumbnails) => {
  if (!Array.isArray(thumbnails) || !thumbnails.length) return null;
  return [...thumbnails].sort((a, b) => (b.width || 0) - (a.width || 0))[0]?.url || null;
};

/**
 * @param {any} raw
 * @param {(raw: any) => string} mimeOf
 * @param {(raw: any) => object} [extra]
 */
const streamFrom = (raw, mimeOf, extra) => ({
  format: String(mimeOf(raw) || '').split('/')[1] || '',
  mime: mimeOf(raw) || '',
  bitrate: Math.round((Number(raw.bitrate) || 0) / 1000) || null,
  size: Number(raw.contentLength) > 0 ? Number(raw.contentLength) : -1,
  url: raw.url,
  ...(extra ? extra(raw) : {}),
});

const webInfoInvidious = async(base, id) => {
  const data = await fetchJson(`${base}/api/v1/videos/${id}`);
  if (!data?.title) throw new Error('respuesta sin datos');
  const adaptive = Array.isArray(data.adaptiveFormats) ? data.adaptiveFormats : [];
  const isAudio = (s) => String(s.type || '').startsWith('audio/');
  const isVideo = (s) => String(s.type || '').startsWith('video/');
  return {
    id,
    title: data.title,
    artist: data.author || '',
    duration: Number(data.lengthSeconds) || null,
    thumbnail: bestThumbOf(data.videoThumbnails),
    audioStreams: (data.audioFormats?.length ? data.audioFormats : adaptive.filter(isAudio)).map((s) =>
      streamFrom(s, (x) => x.type),
    ),
    videoStreams: (data.formatStreams || []).filter((s) => String(s.type || '').startsWith('video/')).map((s) =>
      streamFrom(s, (x) => x.type, (x) => ({
        resolution: x.qualityLabel || (x.height ? `${x.height}p` : ''),
        width: x.width || null,
        height: x.height || null,
        fps: x.fps || null,
      })),
    ),
    videoOnlyStreams: adaptive.filter(isVideo).map((s) =>
      streamFrom(s, (x) => x.type, (x) => ({
        resolution: x.qualityLabel || (x.height ? `${x.height}p` : ''),
        width: x.width || null,
        height: x.height || null,
        fps: x.fps || null,
      })),
    ),
  };
};

const webInfoPiped = async(base, id) => {
  const data = await fetchJson(`${base}/streams/${id}`);
  if (!data?.title) throw new Error('respuesta sin datos');
  const toStream = (s, extra) =>
    streamFrom(
      { ...s, contentLength: s.contentLength },
      (x) => x.mimeType,
      (x) => ({
        resolution: extra.resolutionOf(x),
        width: x.width || null,
        height: x.height || null,
        fps: x.fps || null,
      }),
    );
  const videos = (Array.isArray(data.videoStreams) ? data.videoStreams : []).filter(
    (s) =>
      String(s.mimeType || '').startsWith('video/') &&
      !/LBRY|HLS/i.test(String(s.quality || '')) &&
      ((s.height || 0) > 0 || /^\d+p/.test(String(s.quality || ''))),
  );
  const audios = (Array.isArray(data.audioStreams) ? data.audioStreams : []).filter((s) =>
    String(s.mimeType || '').startsWith('audio/'),
  );
  return {
    id,
    title: data.title,
    artist: data.uploader || '',
    duration: Number(data.duration) || null,
    thumbnail: data.thumbnailUrl || null,
    audioStreams: audios.map((s) => streamFrom(s, (x) => x.mimeType)),
    videoStreams: videos
      .filter((s) => s.videoOnly === false)
      .map((s) => toStream(s, { resolutionOf: (x) => x.quality || (x.height ? `${x.height}p` : '') })),
    videoOnlyStreams: videos
      .filter((s) => s.videoOnly !== false)
      .map((s) => toStream(s, { resolutionOf: (x) => x.quality || (x.height ? `${x.height}p` : '') })),
  };
};

const webInfo = async(id) => {
  let lastError = null;
  for (const base of WEB_PIPED) {
    try {
      return await webInfoPiped(base, id);
    } catch (error) {
      lastError = error;
    }
  }
  for (const base of WEB_INVIDIOUS) {
    try {
      return await webInfoInvidious(base, id);
    } catch (error) {
      lastError = error;
    }
  }
  throw new Error(
    `En la web, los formatos salen de instancias públicas (Piped/Invidious) y ahora mismo ninguna responde entera. Reinténtalo en unos minutos o usa la APK. (${lastError?.message || 'sin respuesta'})`,
  );
};

const webSearchItems = (rawItems, mapOf) => {
  const seen = new Set();
  const items = [];
  for (const raw of rawItems || []) {
    const item = mapOf(raw);
    if (item?.id && !seen.has(item.id)) {
      seen.add(item.id);
      items.push(item);
    }
  }
  return items;
};

const webSearch = async(query) => {
  const q = encodeURIComponent(query);
  for (const base of WEB_PIPED) {
    try {
      const data = await fetchJson(`${base}/search?q=${q}&filter=videos`);
      const items = webSearchItems(data?.items, (raw) => ({
        id: parseYouTubeId(raw.url) || parseYouTubeId(raw.videoId),
        title: raw.title || '',
        artist: raw.uploader || '',
        duration: Number(raw.duration) || null,
        thumbnail: raw.thumbnail || bestThumbOf(raw.videoThumbnails),
      }));
      if (items.length) return items;
    } catch {
      // Next instance.
    }
  }
  for (const base of WEB_INVIDIOUS) {
    try {
      const data = await fetchJson(`${base}/api/v1/search?q=${q}&type=video`);
      const items = webSearchItems(Array.isArray(data) ? data : data?.items, (raw) => ({
        id: raw.videoId || parseYouTubeId(raw.url),
        title: raw.title || '',
        artist: raw.author || '',
        duration: Number(raw.lengthSeconds) || null,
        thumbnail: bestThumbOf(raw.videoThumbnails),
      }));
      if (items.length) return items;
    } catch {
      // Next instance.
    }
  }
  throw new Error('Ninguna instancia pública de búsqueda responde ahora mismo.');
};

const webTrending = async() => {
  for (const base of WEB_PIPED) {
    try {
      const data = await fetchJson(`${base}/trending?region=US`);
      const items = webSearchItems(Array.isArray(data) ? data : data?.items, (raw) => ({
        id: parseYouTubeId(raw.url) || parseYouTubeId(raw.videoId),
        title: raw.title || '',
        artist: raw.uploader || '',
        duration: Number(raw.duration) || null,
        thumbnail: raw.thumbnail || bestThumbOf(raw.videoThumbnails),
      }));
      if (items.length) return items;
    } catch {
      // Next instance.
    }
  }
  for (const base of WEB_INVIDIOUS) {
    try {
      const data = await fetchJson(`${base}/api/v1/trending`);
      const items = webSearchItems(Array.isArray(data) ? data : data?.items, (raw) => ({
        id: raw.videoId || parseYouTubeId(raw.url),
        title: raw.title || '',
        artist: raw.author || '',
        duration: Number(raw.lengthSeconds) || null,
        thumbnail: bestThumbOf(raw.videoThumbnails),
      }));
      if (items.length) return items;
    } catch {
      // Next instance.
    }
  }
  return [];
};

/**
 * Speed ceiling for the web reader: after each chunk, if the transfer is ahead
 * of the chosen rate, wait the difference out before reading more. Backpressure
 * then slows the server down the same way a pause does; nothing is re-fetched.
 */
const holdToLimit = async(received, startedAt) => {
  const limit = speedLimitBytes();
  if (!limit) return;
  const behind = (received / limit) * 1000 - (Date.now() - startedAt);
  if (behind > 0) await new Promise((resolve) => setTimeout(resolve, Math.min(1000, behind)));
};

const webControllers = new Map();

/**
 * Browser download path: fetch the stream with a reader so progress/speed
 * behave like the native one, then hand the blob to the browser's own
 * download (it lands in the user's Downloads folder). The blob URL also
 * plays in-session; it does not survive a reload, unlike the native files.
 */
const webDownload = async(entry, choice) => {
  const controller = new AbortController();
  webControllers.set(entry.id, controller);
  let pollTimer = null;
  try {
    // With the local engine up, every web download goes through it: it runs
    // yt-dlp (merge picture+sound, convert to MP3) and proxies the bytes, so
    // the browser never has to reach googlevideo (no CORS) or run a muxer.
    let target = choice.url;
    let prepareJob = '';
    const sourceUrl = entry.sourceUrl || choice.url;
    if (await engineHealth()) {
      if (choice.audioFormat) {
        prepareJob = entry.id;
        target = `${engineBase()}/api/mp3?url=${encodeURIComponent(sourceUrl)}&quality=${encodeURIComponent(choice.audioQuality || '320K')}&job=${encodeURIComponent(prepareJob)}`;
      } else if (choice.ytPair) {
        prepareJob = entry.id;
        target = `${engineBase()}/api/merge?url=${encodeURIComponent(sourceUrl)}&selector=${encodeURIComponent(choice.ytPair)}&name=${encodeURIComponent(entry.fileName)}&job=${encodeURIComponent(prepareJob)}`;
      } else if (choice.url) {
        target = `${engineBase()}/api/download?src=${encodeURIComponent(choice.url)}&name=${encodeURIComponent(entry.fileName)}`;
      }
    }
    // merge/mp3: yt-dlp works before the response starts, so the engine
    // reports its own progress; poll it and fill the bar up to 90%.
    let headersSeen = false;
    if (prepareJob) {
      pollTimer = setInterval(async() => {
        if (headersSeen || controller.signal.aborted || pausedIds.has(entry.id)) return;
        try {
          const data = await fetchJson(`${engineBase()}/api/job?id=${encodeURIComponent(prepareJob)}`, 2000);
          if (headersSeen) return;
          const prepare = Math.min(90, Math.round((Number(data?.percent) || 0) * 0.9));
          const current = state.entries.find((item) => item.id === entry.id);
          if (current && prepare > (current.progress || 0)) {
            patchEntry(entry.id, { progress: prepare, received: current.received || 0 });
          }
        } catch {
          // The next poll (or the response) answers.
        }
      }, 600);
    }
    const res = await fetch(target, { signal: controller.signal });
    headersSeen = true;
    if (pollTimer) clearInterval(pollTimer);
    if (!res.ok || !res.body) throw new Error(`http ${res.status}`);
    const total = Number(res.headers.get('content-length')) || entry.choiceSize || 0;
    const reader = res.body.getReader();
    const chunks = [];
    let received = 0;
    const transferStart = Date.now();
    let lastAt = Date.now();
    let lastReceived = 0;
    let speed = 0;
    let lastPercent = -1;
    if (prepareJob) {
      // The preparation already filled 0..90; the file transfer takes 90..99.
      lastPercent = 90;
      patchEntry(entry.id, { progress: 90 });
    }
    for (;;) {
      // Paused: stop taking bytes. TCP backpressure holds the server side, so
      // continuing reads the same stream instead of starting a new request.
      await waitWhilePaused(entry.id);
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      received += value.byteLength;
      await holdToLimit(received, transferStart);
      const ratio = total ? Math.min(1, received / total) : 0;
      const percent = prepareJob
        ? Math.min(99, 90 + Math.floor(ratio * 9))
        : total
          ? Math.min(99, Math.round(ratio * 100))
          : 0;
      if (percent !== lastPercent) {
        lastPercent = percent;
        const now = Date.now();
        if (now > lastAt) {
          const instant = ((received - lastReceived) / (now - lastAt)) * 1000;
          if (instant >= 0) speed = Math.round(speed ? instant * 0.5 + speed * 0.5 : instant);
          lastAt = now;
          lastReceived = received;
        }
        patchEntry(entry.id, {
          progress: percent,
          speed,
          received,
          etaSec: total && speed ? Math.ceil((total - received) / speed) : null,
        });
      }
    }
    const blob = new Blob(chunks, { type: choice.mime || '' });
    const blobUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = blobUrl;
    anchor.download = entry.fileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    return { path: null, size: blob.size, blobUrl };
  } finally {
    if (pollTimer) clearInterval(pollTimer);
    webControllers.delete (entry.id);
  }
};

const wireProgress = (plugin) => {
  if (progressWired || typeof plugin.addListener !== 'function') return;
  progressWired = true;
  plugin.addListener('dlProgress', (event) => {
    // HD downloads report per phase: "<entryId>:v" (video), ":a" (audio),
    // ":m" (mux). Scale each phase into its slice of the whole bar.
    const rawId = String(event?.id || '');
    const phase = rawId.match(/:(v|a|m)$/)?.[1] || '';
    const entry = state.entries.find((item) => item.id === (phase ? rawId.slice(0, -2) : rawId));
    if (!entry || entry.status !== 'downloading') return;
    const rawPercent = Math.max(0, Math.min(100, Number(event.progress) || 0));
    const percent = phase === 'v'
      ? Math.round(rawPercent * 0.45)
      : phase === 'a'
        ? Math.round(45 + rawPercent * 0.45)
        : phase === 'm'
          ? Math.round(90 + rawPercent * 0.1)
          : rawPercent;
    const patch = { progress: percent };
    if (entry.choiceSize) {
      const received = (percent / 100) * entry.choiceSize;
      const now = Date.now();
      const previous = speeds.get(entry.id);
      if (previous && now > previous.at) {
        const instant = ((received - previous.bytes) / (now - previous.at)) * 1000;
        if (instant >= 0) {
          patch.speed = Math.round(previous.speed ? instant * 0.5 + previous.speed * 0.5 : instant);
        }
        patch.received = Math.round(received);
        patch.etaSec = patch.speed > 0 ? Math.ceil((entry.choiceSize - received) / patch.speed) : null;
      }
      speeds.set(entry.id, { at: now, bytes: received, speed: patch.speed || 0 });
    }
    patchEntry(entry.id, patch);
  });
};

// ── The queue ──────────────────────────────────────────────────────────────
// startDownload only enqueues; the pump below decides what actually runs.
// Everything that frees a slot calls pump() again: a finished transfer, a
// failed one waiting for its next attempt, a cancel, or a higher concurrency
// picked in the settings. A queued entry remembers everything it needs to run,
// so a retry is the same entry going back to the queue — not a duplicate.

const activeIds = new Set();
let pumpTimer = null;

const queueOrder = () =>
  state.entries
    .filter((entry) => entry.status === 'queued')
    .sort(
      (a, b) =>
        (Number(b.priority) || 0) - (Number(a.priority) || 0) ||
        (Number(a.addedAt) || 0) - (Number(b.addedAt) || 0),
    );

const schedulePump = (delay) => {
  if (pumpTimer) return;
  pumpTimer = setTimeout(() => {
    pumpTimer = null;
    pump();
  }, Math.max(250, delay));
};

const baseNameOf = (entry) => entry.baseName || String(entry.fileName || 'video').replace(/\.[A-Za-z0-9]+$/, '');

/** Rebuilds the format choice an entry was queued with. */
const choiceOfEntry = (entry) => {
  if (entry.hdVideoUrl && entry.hdAudioUrl) {
    return {
      kind: 'hd',
      label: entry.label,
      videoStream: { url: entry.hdVideoUrl },
      audioStream: { url: entry.hdAudioUrl },
      size: entry.choiceSize,
      mime: entry.mime,
      // The web engine runs yt-dlp from the same format pair; dropping these
      // here left the browser with no URL to fetch (a 404 every HD retry).
      ytFormatId: entry.ytFormatId || null,
      ytPair: entry.ytPair || null,
    };
  }
  return {
    kind: entry.kind,
    label: entry.label,
    url: entry.streamUrl,
    mime: entry.mime,
    size: entry.choiceSize,
    audioFormat: entry.audioFormat || null,
    audioQuality: entry.audioQuality || null,
    ytFormatId: entry.ytFormatId || null,
    ytPair: entry.ytPair || null,
  };
};

/** Browser notification when a download lands (only where supported). */
const notifyDone = (entry) => {
  try {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    const show = () =>
      new Notification('Descarga completada', {
        body: entry.title || 'Vídeo',
        icon: '/src/assets/icon-192.png',
      });
    if (window.Notification.permission === 'granted') show();
    else if (window.Notification.permission !== 'denied') {
      window.Notification.requestPermission().then((perm) => {
        if (perm === 'granted') show();
      });
    }
  } catch {
    // Notifications not supported in this environment.
  }
};

/** A failed attempt: back in the queue while the retry budget lasts, else error. */
const failedEntry = (id, error) => {
  const entry = state.entries.find((item) => item.id === id);
  if (!entry) {
    pump();
    return;
  }
  const message = String(error?.message || error);
  const attempts = Number(entry.attempts) || 0;
  if (attempts < autoRetryNow()) {
    const delay = Math.min(30000, 2000 * (attempts + 1));
    // A transfer that failed while the reader had it paused stays held:
    // resuming puts it back in the queue instead of starting it behind a
    // "paused" label (a whole list paused must not keep downloading).
    const held = entry.status === 'paused';
    patchEntry(id, {
      status: held ? 'paused' : 'queued',
      heldFromQueue: held ? true : entry.heldFromQueue,
      attempts: attempts + 1,
      error: message,
      retryAt: held ? null : Date.now() + delay,
      progress: 0,
      speed: 0,
      received: 0,
      etaSec: null,
    });
  } else {
    patchEntry(id, { status: 'error', error: message });
  }
  pump();
};

const runEntry = (entry) => {
  const plugin = newPipe();
  if (plugin) wireProgress(plugin);
  const choice = choiceOfEntry(entry);
  const isHd = choice.kind === 'hd';
  const isMp3 = Boolean(choice.audioFormat);
  const baseName = baseNameOf(entry);
  const pageUrl = entry.sourceUrl || entry.streamUrl;
  // A format is produced by exactly one path: MP3 by yt-dlp's converter, a
  // pair with direct URLs by two downloads plus the native mux, a pair
  // without usable URLs (an HLS manifest, a missing link) by yt-dlp with the
  // format pair, and a single stream by its own URL when it is a file.
  const transfer = !plugin
    ? webDownload(entry, choice)
    : isMp3
      ? plugin.ytDownload({
          id: entry.id,
          url: pageUrl,
          fileName: baseName,
          kind: 'audio',
          audioFormat: choice.audioFormat,
          audioQuality: choice.audioQuality || '',
          expectedSize: choice.size || -1,
        })
      : isHd && isDirect(choice.videoStream) && isDirect(choice.audioStream)
        ? plugin
            .downloadUrl({
              id: `${entry.id}:v`,
              url: choice.videoStream.url,
              fileName: `${baseName}.video.mp4`,
              kind: 'video',
            })
            .then((video) =>
              plugin
                .downloadUrl({
                  id: `${entry.id}:a`,
                  url: choice.audioStream.url,
                  fileName: `${baseName}.audio.m4a`,
                  kind: 'audio',
                })
                .then((audio) => ({ videoPath: video?.path, audioPath: audio?.path })),
            )
            .then((parts) =>
              plugin.mux({ id: `${entry.id}:m`, videoPath: parts.videoPath, audioPath: parts.audioPath, fileName: entry.fileName }),
            )
        : choice.ytPair
          ? plugin.ytDownload({
              id: entry.id,
              url: pageUrl,
              formatId: choice.ytPair,
              fileName: baseName,
              kind: 'video',
              expectedSize: choice.size || -1,
            })
          : isDirect({ url: choice.url })
            ? plugin.downloadUrl({ id: entry.id, url: choice.url, fileName: entry.fileName, kind: choice.kind })
            : plugin.ytDownload({
                id: entry.id,
                url: pageUrl,
                formatId: choice.ytFormatId || undefined,
                fileName: baseName,
                kind: choice.kind,
                expectedSize: choice.size || -1,
              });
  transfer
    .then((result) => {
      activeIds.delete (entry.id);
      if (cancelled.has(entry.id)) {
        pump();
        return;
      }
      speeds.delete (entry.id);
      patchEntry(entry.id, {
        status: 'done',
        progress: 100,
        path: result?.path || null,
        blobUrl: result?.blobUrl || null,
        published: result?.blobUrl ? 'browser' : null,
        size: Number(result?.size) || entry.choiceSize || null,
        error: null,
      });
      notifyDone(entry);
      pump();
    })
    .catch ((error) => {
      activeIds.delete (entry.id);
      speeds.delete (entry.id);
      if (cancelled.has(entry.id)) {
        pump();
        return;
      }
      failedEntry(entry.id, error);
    });
};

const launch = (id) => {
  const entry = state.entries.find((item) => item.id === id);
  if (!entry || entry.status !== 'queued') return;
  activeIds.add(id);
  patchEntry(id, {
    status: 'downloading',
    progress: 0,
    speed: 0,
    received: 0,
    etaSec: null,
    error: null,
    retryAt: null,
    heldFromQueue: false,
  });
  const live = state.entries.find((item) => item.id === id);
  if (live) runEntry(live);
};

const pump = () => {
  if (state.queuePaused) return;
  const limit = Math.max(1, concurrencyNow());
  let soonest = Infinity;
  for (;;) {
    if (activeIds.size >= limit) break;
    const queued = queueOrder();
    if (!queued.length) break;
    const now = Date.now();
    const ready = queued.find((entry) => !(Number(entry.retryAt) > now));
    if (!ready) {
      soonest = Math.min(...queued.map((entry) => Number(entry.retryAt) || now));
      break;
    }
    launch(ready.id);
  }
  if (soonest < Infinity) schedulePump(soonest - Date.now());
};

/** Moves one queued entry to a new position; priorities become the order. */
const reorderQueue = (id, toIndex) => {
  const list = queueOrder();
  const from = list.findIndex((entry) => entry.id === id);
  if (from < 0) return;
  const [moved] = list.splice(from, 1);
  const index = Math.max(0, Math.min(list.length, toIndex));
  list.splice(index, 0, moved);
  patchEntries(list.map((entry, i) => [entry.id, { priority: list.length - i }]));
  pump();
};

// The last resort for a player with nothing streamable: yt-dlp downloads
// picture and sound and FFmpeg merges them into one MP4. Very long videos are
// skipped (the wait would be worse than the error) and one prepared file is
// cached per video so a retry does not download it again.
const PLAYBACK_MAX_SECONDS = 1200;
const PREPARE_SELECTOR = 'bv[height<=480][vcodec^=avc1]+ba[ext=m4a]/bv[height<=480]+ba/b[height<=480]/b';
const preparedPlayback = new Map();
const preparePlayableFile = async(plugin, pageUrl, id) => {
  const key = `file:${id || pageUrl}`;
  const cached = preparedPlayback.get(key);
  if (cached) return cached;
  const result = await plugin.ytDownload({
    id: `${id || 'play'}:play`,
    url: pageUrl,
    formatId: PREPARE_SELECTOR,
    fileName: `${id || 'play'}.play`,
    kind: 'video',
  });
  const prepared = result?.path ? { src: fileSrc(result.path), kind: 'video' } : null;
  if (prepared) preparedPlayback.set(key, prepared);
  return prepared;
};

export const downloader = {
  get: () => state,

  subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete (listener);
  },

  entryById(id) {
    return state.entries.find((entry) => entry.id === id) || null;
  },

  /** Resolves a pasted link (or bare id) into metadata + format choices. */
  async analyze(input) {
    const text = String(input || '').trim();
    const id = parseYouTubeId(text);
    if (!id && !/^https?:\/\//i.test(text)) {
      throw new Error('Pega un enlace válido (YouTube, SoundCloud, Bandcamp, PeerTube…).');
    }
    const plugin = newPipe();
    if (plugin) {
      wireProgress(plugin);
      // A playlist link (or a watch URL carrying list=) is the list itself.
      // NewPipe handles YouTube/its services natively; yt-dlp covers the rest.
      if (looksLikePlaylist(text)) {
        if (plugin.playlist) {
          try {
            const list = await plugin.playlist({ url: text });
            const entries = Array.isArray(list?.entries) ? list.entries : [];
            return {
              playlist: {
                id: list?.id || '',
                title: list?.title || 'Lista',
                artist: list?.artist || '',
                sourceUrl: list?.sourceUrl || text,
                itemCount: list?.itemCount || entries.length,
                entries,
              },
            };
          } catch {
            // yt-dlp below may still read it.
          }
        }
        if (plugin.ytPlaylist) {
          const list = await plugin.ytPlaylist({ url: text });
          const entries = Array.isArray(list?.entries) ? list.entries : [];
          if (entries.length) {
            return {
              playlist: {
                id: list?.id || '',
                title: list?.title || 'Lista',
                artist: list?.artist || '',
                sourceUrl: text,
                itemCount: list?.itemCount || entries.length,
                entries,
              },
            };
          }
        }
      }
      // Native: NewPipe's extractor (YouTube, SoundCloud, Bandcamp, PeerTube)
      // first; yt-dlp (no FFmpeg) answers for every site it knows. HD is merged
      // by the native mux(); without FFmpeg there is no MP3 conversion.
      try {
        const info = id ? await plugin.info({ id }) : await plugin.info({ url: text });
        return formatChoicesOf(info, { canMp3: false, canMerge: true });
      } catch (newPipeError) {
        if (!plugin.ytInfo) throw newPipeError;
        const ytData = await plugin.ytInfo({ url: text });
        return formatChoicesOf(ytData, { canMp3: false, canMerge: true });
      }
    }
    // Web: yt-dlp through the local engine. The browser cannot run yt-dlp, so
    // the engine does; only when it is not running does the public-instance
    // path answer (YouTube only).
    if (await engineHealth()) {
      try {
        const data = await engineJson(`/api/info?url=${encodeURIComponent(text)}`, 150000);
        if (data.kind === 'playlist') {
          return {
            playlist: {
              id: data.id || '',
              title: data.title || 'Lista',
              artist: data.artist || '',
              sourceUrl: data.sourceUrl || text,
              itemCount: data.itemCount || (Array.isArray(data.entries) ? data.entries.length : 0),
              entries: Array.isArray(data.entries) ? data.entries : [],
            },
          };
        }
        return formatChoicesOf({ ...data, sourceUrl: data.sourceUrl || text }, { canMp3: true, canMerge: true });
      } catch (engineError) {
        if (!id) throw engineError;
      }
    }
    if (!id) {
      throw new Error(
        'Arranca el motor local (npm run engine) para analizar enlaces que no sean de YouTube; SoundCloud, Bandcamp y otros también necesitan la APK.',
      );
    }
    const formatted = formatChoicesOf(await webInfo(id), { canMerge: false });
    formatted.hdOptions = [];
    return formatted;
  },

  /** Trending row for the home screen (YouTube trending feed). */
  async trending() {
    const plugin = newPipe();
    if (plugin) {
      const result = await plugin.trending({ limit: 12 });
      return Array.isArray(result?.items) ? result.items : [];
    }
    if (await engineHealth()) {
      try {
        const data = await engineJson(
          `/api/info?url=${encodeURIComponent('https://www.youtube.com/feed/trending')}`,
          90000,
        );
        const entries = Array.isArray(data.entries) ? data.entries : [];
        if (entries.length) return entries.map((entry) => ({ ...entry, url: entry.url || WATCH_URL(entry.id) }));
      } catch {
        // Public instances below.
      }
    }
    return webTrending();
  },

  /** Keyword search (videos only), as the home screen's second path. */
  async searchVideos(query) {
    const plugin = newPipe();
    if (plugin) {
      const result = await plugin.search({ query: String(query || ''), limit: 50 });
      return Array.isArray(result?.items) ? result.items : [];
    }
    if (await engineHealth()) {
      try {
        const data = await engineJson(
          `/api/search?q=${encodeURIComponent(String(query || ''))}&limit=30`,
          90000,
        );
        const items = Array.isArray(data.items) ? data.items : [];
        if (items.length) return items.map((item) => ({ ...item, url: item.url || (item.id ? WATCH_URL(item.id) : '') }));
      } catch {
        // Public instances below.
      }
    }
    return webSearch(String(query || ''));
  },

  /**
   * Search filtered by result kind: "videos" (default), "channels" or
   * "playlists". Native NewPipe can ask YouTube for each kind; the web
   * engine only returns videos, so other kinds come back empty there.
   */
  async searchSource(query, type = 'videos') {
    const text = String(query || '');
    const plugin = newPipe();
    if (plugin) {
      const result = await plugin.search({ query: text, limit: 50, type });
      return Array.isArray(result?.items) ? result.items : [];
    }
    const items = await this.searchVideos(text);
    return type === 'videos' ? items : [];
  },

  /**
   * A channel: name, avatar, subscriber count and its first videos. Native
   * NewPipe extraction (there is no channel view on the web path).
   */
  async channel(url) {
    const text = String(url || '').trim();
    const plugin = newPipe();
    if (plugin?.channel) return plugin.channel({ url: text });
    throw new Error('Ver canales dentro de la app necesita la APK.');
  },

  /**
   * "Más sugerencias": the videos that follow this one. YouTube's own auto-mix
   * (`list=RD<id>`) is a plain playlist for yt-dlp, so the same code path that
   * lists a playlist lists the suggestions (minus the video being watched).
   */
  /**
   * What to watch next, up to `limit` entries. The fast sources paint first
   * and the slower ones top the list up: `onUpdate` receives every partial
   * list, so the screen shows something after a second or two instead of
   * waiting for the slowest source. NewPipe's own related list is the fast
   * answer; the radio mix and a title search fill it to the requested count.
   */
  async related(item, limit = 20, onUpdate = null) {
    const text = String(item?.url || item?.sourceUrl || '').trim();
    const id = item?.id || parseYouTubeId(text);
    const pageUrl = /^https?:\/\//i.test(text) ? text : id ? WATCH_URL(id) : '';
    if (!pageUrl) return [];
    const cap = Math.min(Math.max(Number(limit) || 20, 1), 200);
    const seen = new Set(id ? [String(id)] : []);
    const collected = [];
    /** Adds only new entries, publishes the partial list, returns its size. */
    const keep = (entries) => {
      for (const entry of Array.isArray(entries) ? entries : []) {
        if (collected.length >= cap) break;
        const key = String(entry?.id || entry?.url || '');
        if (!key || seen.has(key) || !entry?.title) continue;
        seen.add(key);
        collected.push({ ...entry, url: entry.url || (entry.id ? WATCH_URL(entry.id) : '') });
      }
      onUpdate?. (collected.slice());
      return collected.length;
    };
    const plugin = newPipe();
    if (plugin) {
      // The fast sources run together: the related list and a title search
      // both answer in a second or two, and each paints as it lands.
      const title = String(item?.title || '').trim();
      const fast = [];
      if (id) {
        fast.push(
          sharedInfo(plugin, id)
            .then((info) => keep(info?.related))
            .catch (() => 0),
        );
      }
      const artist = String(item?.artist || '').trim();
      for (const query of [title, artist !== title ? artist : ''].filter(Boolean)) {
        fast.push(
          plugin
            .search({ query, limit: cap })
            .then((result) => keep(result?.items))
            .catch (() => 0),
        );
      }
      await Promise.allSettled(fast);
      if (collected.length >= cap) return collected;
      if (plugin.ytPlaylist && id && collected.length < cap) {
        try {
          const list = await plugin.ytPlaylist({ url: `https://www.youtube.com/watch?v=${id}&list=RD${id}` });
          if (keep(list?.entries) >= cap) return collected;
        } catch {
          // Keep what the first source gave.
        }
      }
      return collected;
    }
    if (!(await engineHealth())) return collected;
    try {
      const data = await engineJson(
        `/api/related?url=${encodeURIComponent(pageUrl)}&limit=${cap}`,
        90000,
      );
      if (keep(data.items) >= cap) return collected;
    } catch {
      // Fall through to the title search.
    }
    const title = String(item?.title || '').trim();
    if (!title || collected.length >= cap) return collected;
    try {
      const data = await engineJson(`/api/search?q=${encodeURIComponent(title)}&limit=${cap + 1}`, 60000);
      keep(data.items);
    } catch {
      // Keep what we have.
    }
    return collected;
  },

  /**
   * A URL the <video> element can play right away for a video that has not
   * been downloaded — pressing the card opens the video, not a download.
   * Native: the first stream that already has sound (NewPipe's muxed 360p/720p,
   * or yt-dlp's for sites it knows). Web: the engine merges picture + sound
   * into a temp MP4 and streams it; without the engine the public instance's
   * muxed stream is used.
   */
  async playable(item, options = {}) {
    const fresh = Boolean(options?.fresh);
    const text = String(item?.url || item?.sourceUrl || '').trim();
    const id = item?.id || parseYouTubeId(text);
    const pageUrl = /^https?:\/\//i.test(text) ? text : id ? WATCH_URL(id) : '';
    if (!pageUrl) throw new Error('Este resultado no tiene un enlace reproducible.');
    const plugin = newPipe();
    if (plugin) {
      // YouTube (2026-12) serves picture and sound apart, and sometimes
      // refuses one extractor and not the other. Each source is tried, what
      // this WebView can decode is preferred, and the reasons are kept in
      // the error because it is the only thing the reader has to act on.
      const problems = [];
      const pick = (info) => {
        const muxed = bestMuxed(info);
        if (muxed && browserCanPlay(muxed.mime)) return { src: muxed.url, kind: 'video' };
        // Picture and sound as two streams: the WebView plays both at once
        // and the screen keeps them in sync, so nothing is downloaded in
        // full before the first frame.
        const videoOnly = bestVideoOnly(info);
        const audio = bestAudioStream(info);
        if (videoOnly && audio && browserCanPlay(videoOnly.mime) && browserCanPlay(audio.mime)) {
          // The formats travel with the answer so a failed playback can say
          // what it tried, instead of a broken box nobody can explain.
          return {
            kind: 'video',
            videoSrc: videoOnly.url,
            audioSrc: audio.url,
            videoMeta: [videoOnly.height ? `${videoOnly.height}p` : '', videoOnly.mime, videoOnly.ytFormatId ? `itag ${videoOnly.ytFormatId}` : ''].filter(Boolean).join(' · '),
            audioMeta: [audio.mime, audio.ytFormatId ? `itag ${audio.ytFormatId}` : ''].filter(Boolean).join(' · '),
            poster: item?.thumbnail || '',
          };
        }
        return null;
      };
      // YouTube throttles a busy IP for a moment and answers LOGIN_REQUIRED
      // ("confirm you're not a bot") or 429; the same call a second later
      // succeeds. A short retry turns that refusal into a playback instead
      // of an error screen the reader has to close and reopen.
      const transient = (error) =>
        /LOGIN_REQUIRED|not a bot|429|too many|temporar|timed? ?out|timeout|socket|reset|econn|failed to fetch|http 403/i.test(
          String(error?.message || error),
        );
      const withRetry = async(run, attempts = 3) => {
        let last;
        for (let attempt = 1; attempt <= attempts; attempt++) {
          try {
            return await run();
          } catch (error) {
            last = error;
            if (attempt === attempts || !transient(error)) break;
            await new Promise((resolve) => setTimeout(resolve, 600 * attempt));
          }
        }
        throw last;
      };
      if (id) {
        try {
          // A renewal must not read the cached answer: it is the one that
          // just failed (the cache only saves the first extraction).
          const picked = pick(await withRetry(() => (fresh ? plugin.info({ id }) : sharedInfo(plugin, id))));
          if (picked) return picked;
          problems.push('NewPipe: sin formato que este reproductor entienda');
        } catch (error) {
          problems.push(`NewPipe: ${shortError(error)}`);
        }
      }
      if (plugin.ytInfo) {
        try {
          const picked = pick(await withRetry(() => plugin.ytInfo({ url: pageUrl })));
          if (picked) return picked;
          problems.push('yt-dlp: sin formato que este reproductor entienda');
        } catch (error) {
          problems.push(`yt-dlp: ${shortError(error)}`);
        }
      }
      // Nothing extracted plays as it arrives: yt-dlp downloads it and
      // FFmpeg turns it into one compatible MP4 (the APK ships both).
      if (plugin.ytDownload && !(Number(item?.duration) > PLAYBACK_MAX_SECONDS)) {
        try {
          const prepared = await preparePlayableFile(plugin, pageUrl, id);
          if (prepared) return prepared;
          problems.push('yt-dlp: no se pudo preparar el archivo');
        } catch (error) {
          problems.push(`preparación: ${shortError(error)}`);
        }
      }
      throw new Error(`No se encontró un formato reproducible con sonido. ${problems.join(' · ')}`);
    }
    if (await engineHealth()) {
      const query = new URLSearchParams({
        url: pageUrl,
        selector: 'bestvideo[height<=480][ext=mp4]+bestaudio[ext=m4a]/best[height<=480]/best',
      });
      return { src: `${engineBase()}/api/merge?${query.toString()}`, kind: 'video' };
    }
    if (id) {
      const stream = bestMuxed(await webInfo(id));
      if (stream) return { src: stream.url, kind: 'video' };
    }
    throw new Error('Activa el motor (npm run engine) o usa la APK para reproducir este vídeo.');
  },

  /**
   * One MP4 prepared by yt-dlp + FFmpeg for a video whose streams the
   * player cannot use as they arrive (cached per video).
   */
  async preparePlayable(item) {
    const plugin = newPipe();
    if (!plugin?.ytDownload) throw new Error('Preparar el vídeo necesita la APK.');
    // A 4-hour show would download for hours before the first frame: the
    // same limit applies here as in playable().
    if (Number(item?.duration) > PLAYBACK_MAX_SECONDS) {
      throw new Error('El vídeo es demasiado largo para preparar una copia: usa Descargar.');
    }
    const text = String(item?.url || item?.sourceUrl || '').trim();
    const id = item?.id || parseYouTubeId(text);
    const pageUrl = /^https?:\/\//i.test(text) ? text : id ? WATCH_URL(id) : '';
    if (!pageUrl) throw new Error('Este resultado no tiene un enlace reproducible.');
    return preparePlayableFile(plugin, pageUrl, id);
  },

  /** Queues one download; the pump starts it when a slot is free. */
  startDownload(info, choice) {
    const plugin = newPipe();
    const id = entryId();
    const isHd = choice.kind === 'hd';
    const isMp3 = Boolean(choice.audioFormat);
    // A yt-dlp job runs in its own process, so it cannot be held; HD pairs
    // with direct URLs and plain stream URLs flow through our own loop and
    // can. MP3 conversions and format pairs are yt-dlp jobs too.
    const usesYtProcess = isMp3 || Boolean(choice.ytFormatId || choice.ytPair);
    const pausable = !plugin || !usesYtProcess;
    const ext = isMp3 ? choice.audioFormat : isHd ? 'mp4' : extFor(choice.mime, choice.kind);
    const baseName = sanitizeFileName(info.title);
    const fileName = `${baseName}.${ext}`;
    const entry = {
      id,
      videoId: info.id,
      title: info.title || 'Vídeo',
      artist: info.artist || '',
      duration: info.duration ?? null,
      thumbnail: info.thumbnail || null,
      kind: isHd ? 'video' : choice.kind,
      label: choice.label,
      mime: isMp3 ? choice.mime || 'audio/mpeg' : isHd ? 'video/mp4' : choice.mime || null,
      streamUrl: isMp3 ? info.sourceUrl || choice.url : isHd ? choice.videoStream?.url : choice.url,
      audioFormat: choice.audioFormat || null,
      audioQuality: choice.audioQuality || null,
      sourceUrl: info.sourceUrl || null,
      ytFormatId: choice.ytFormatId || null,
      ytPair: choice.ytPair || null,
      hdVideoUrl: isHd ? choice.videoStream?.url || null : null,
      hdAudioUrl: isHd ? choice.audioStream?.url || null : null,
      choiceSize: choice.size || null,
      baseName,
      fileName,
      blobUrl: null,
      status: 'queued',
      pausable,
      priority: 0,
      attempts: 0,
      retryAt: null,
      progress: 0,
      speed: 0,
      received: 0,
      etaSec: null,
      path: null,
      size: null,
      published: null,
      error: null,
      addedAt: Date.now(),
    };
    state = { ...state, entries: [entry, ...state.entries] };
    commit();
    pump();
    return state.entries.find((item) => item.id === id) || entry;
  },

  cancelDownload(id) {
    cancelled.add(id);
    speeds.delete (id);
    setPaused(id, false);
    activeIds.delete (id);
    try {
      webControllers.get(id)?.abort();
      newPipe()?.cancel?. ({ id });
    } catch {
      // The optimistic status below is what the reader sees either way.
    }
    patchEntry(id, { status: 'cancelled', error: null });
    pump();
  },

  /** Holds a running transfer (or a waiting one) without losing what it has. */
  pauseDownload(id) {
    const entry = state.entries.find((item) => item.id === id);
    if (!entry) return;
    // A queued entry (e.g. a retry waiting its turn in a paused list) is
    // taken out of the queue; resumeDownload puts it back there.
    if (entry.status === 'queued') {
      patchEntry(id, { status: 'paused', heldFromQueue: true, retryAt: null });
      return;
    }
    if (entry.status !== 'downloading' || !entry.pausable) return;
    setPaused(id, true);
    try {
      newPipe()?.pause?. ({ id });
    } catch {
      // The web gate below still holds the reader.
    }
    patchEntry(id, { status: 'paused' });
  },

  /** Continues a paused transfer from the byte it stopped at. */
  resumeDownload(id) {
    const entry = state.entries.find((item) => item.id === id);
    if (!entry || entry.status !== 'paused') return;
    if (entry.heldFromQueue) {
      patchEntry(id, { status: 'queued', heldFromQueue: false });
      pump();
      return;
    }
    setPaused(id, false);
    try {
      newPipe()?.resume?. ({ id });
    } catch {
      // Nothing native to resume: the web reader is the one waiting.
    }
    patchEntry(id, { status: 'downloading' });
  },

  /** Sends a failed (or cancelled) entry back to the queue, same entry. */
  retry(id) {
    const entry = state.entries.find((item) => item.id === id);
    if (!entry) throw new Error('Ese archivo ya no está en la lista.');
    if (!entry.streamUrl && !entry.sourceUrl && !entry.hdVideoUrl) {
      throw new Error('Este enlace caducó: vuelve a analizar el vídeo para reintentar.');
    }
    cancelled.delete (id);
    patchEntry(id, {
      status: 'queued',
      attempts: 0,
      error: null,
      retryAt: null,
      progress: 0,
      speed: 0,
      received: 0,
      etaSec: null,
      heldFromQueue: false,
    });
    pump();
    return state.entries.find((item) => item.id === id) || null;
  },

  /** Puts every failed or cancelled entry back in the queue at once. */
  retryAll() {
    const failed = state.entries.filter(
      (entry) => (entry.status === 'error' || entry.status === 'cancelled') && (entry.streamUrl || entry.sourceUrl || entry.hdVideoUrl),
    );
    if (!failed.length) return 0;
    for (const entry of failed) {
      cancelled.delete (entry.id);
      speeds.delete (entry.id);
      setPaused(entry.id, false);
    }
    patchEntries(
      failed.map((entry) => [
        entry.id,
        {
          status: 'queued',
          attempts: 0,
          error: null,
          retryAt: null,
          progress: 0,
          speed: 0,
          received: 0,
          etaSec: null,
          heldFromQueue: false,
        },
      ]),
    );
    pump();
    return failed.length;
  },

  /** Moves a queued entry to the front (next free slot). */
  downloadNow(id) {
    reorderQueue(id, 0);
  },

  /** Moves a queued entry one place up (-1) or down (+1). */
  moveInQueue(id, delta) {
    const list = queueOrder();
    const index = list.findIndex((entry) => entry.id === id);
    if (index < 0) return;
    reorderQueue(id, index + delta);
  },

  /** What the queue header shows: paused flag, waiting/active counts and limit. */
  queueStatus() {
    const entries = state.entries;
    return {
      paused: Boolean(state.queuePaused),
      queued: entries.filter((entry) => entry.status === 'queued').length,
      active: entries.filter((entry) => entry.status === 'downloading').length,
      pausedTransfers: entries.filter((entry) => entry.status === 'paused').length,
      limit: Math.max(1, concurrencyNow()),
    };
  },

  /** Stops the queue from starting anything new (running ones untouched). */
  pauseQueue() {
    if (state.queuePaused) return;
    state = { ...state, queuePaused: true };
    commit();
  },

  /** Lets the queue start again what it was holding. */
  resumeQueue() {
    if (!state.queuePaused) return;
    state = { ...state, queuePaused: false };
    commit();
    pump();
  },

  /** Copies a finished download into the public Downloads/VideoTouch folder. */
  async publish(id) {
    const pending = publishRequests.get(id);
    if (pending) return pending;
    const entry = state.entries.find((item) => item.id === id);
    if (!entry?.path && !entry?.blobUrl) throw new Error('Primero termina la descarga.');
    if (entry.published) return;
    if (!newPipe()) {
      // The browser already saved the file into the user's Downloads folder.
      patchEntry(id, { publishing: false, published: 'browser', publishError: null });
      return;
    }
    if (!entry.path) throw new Error('Primero termina la descarga.');
    const plugin = newPipe();
    const request = Promise.resolve().then(async() => {
      patchEntry(id, { publishing: true, publishError: null });
      try {
        const result = await plugin.publish({ path: entry.path, kind: entry.kind });
        patchEntry(id, { publishing: false, published: result?.uri || result?.path || 'saved' });
      } catch (error) {
        patchEntry(id, { publishing: false, publishError: String(error?.message || error) });
        throw error;
      } finally {
        publishRequests.delete (id);
      }
    });
    publishRequests.set(id, request);
    return request;
  },

  /** Opens the in-app browser (APK) and resolves with the page and media URLs. */
  async openBrowser(startUrl = 'https://www.youtube.com') {
    const plugin = newPipe();
    if (!plugin?.openBrowser) throw new Error('Navegar dentro de la app necesita la APK.');
    const result = await plugin.openBrowser({ url: startUrl });
    return { url: result?.url || null, media: result?.media || null };
  },

  /** Opens a finished download in the system player (needs the APK). */
  async openFile(id) {
    const entry = state.entries.find((item) => item.id === id);
    if (!entry?.path) throw new Error('Primero termina la descarga.');
    const plugin = newPipe();
    if (!plugin?.open) throw new Error('Abrir el archivo necesita la APK.');
    await plugin.open({ path: entry.path, mime: entry.mime || '' });
  },

  removeEntry(id) {
    const entry = state.entries.find((item) => item.id === id);
    if (entry && ['downloading', 'paused'].includes(entry.status) && !entry.heldFromQueue) {
      this.cancelDownload(id);
    }
    speeds.delete (id);
    cancelled.delete (id);
    activeIds.delete (id);
    setPaused(id, false);
    // The blob URL keeps the file alive in memory, and the native file keeps
    // the space: removing an entry removes both.
    if (entry?.blobUrl) {
      try {
        URL.revokeObjectURL(entry.blobUrl);
      } catch {
        // Already revoked.
      }
    }
    if (entry?.path) newPipe()?.delete?. ({ path: entry.path })?.catch?. (() => {});
    state = { ...state, entries: state.entries.filter((entry) => entry.id !== id) };
    commit();
    pump();
  },

  /**
   * Holds everything: the queue stops starting entries and every running
   * transfer that can be held is paused where it is.
   */
  pauseAll() {
    state = { ...state, queuePaused: true };
    commit();
    for (const entry of state.entries) {
      if (entry.status === 'downloading' && entry.pausable) this.pauseDownload(entry.id);
    }
  },

  /** Continues everything: paused transfers resume and the queue restarts. */
  resumeAll() {
    if (state.queuePaused) {
      state = { ...state, queuePaused: false };
      commit();
    }
    for (const entry of state.entries) {
      if (entry.status === 'paused') this.resumeDownload(entry.id);
    }
    pump();
  },

  /** Drops the failed and cancelled entries from the queue (files untouched). */
  clearFailed() {
    const failed = state.entries.filter((entry) => entry.status === 'error' || entry.status === 'cancelled');
    if (!failed.length) return;
    for (const entry of failed) {
      speeds.delete (entry.id);
      cancelled.delete (entry.id);
      setPaused(entry.id, false);
      if (entry.blobUrl) {
        try {
          URL.revokeObjectURL(entry.blobUrl);
        } catch {
          // Already revoked.
        }
      }
    }
    const ids = new Set(failed.map((entry) => entry.id));
    state = { ...state, entries: state.entries.filter((entry) => !ids.has(entry.id)) };
    commit();
  },

  /** "Convertir a audio": starts an MP3 download from the same source page. */
  convertToMp3(id) {
    if (newPipe()) {
      throw new Error('La conversión a MP3 necesita FFmpeg, que no va en esta versión ligera. Descarga el audio en su formato original.');
    }
    const entry = state.entries.find((item) => item.id === id);
    if (!entry) throw new Error('Ese archivo ya no está en la lista.');
    if (!entry.sourceUrl) {
      throw new Error('Este archivo no guarda su enlace original: vuelve a analizar el vídeo para convertirlo.');
    }
    return this.startDownload(
      {
        id: entry.videoId,
        title: entry.title,
        artist: entry.artist,
        thumbnail: entry.thumbnail,
        duration: entry.duration,
        sourceUrl: entry.sourceUrl,
      },
      {
        kind: 'audio',
        audioFormat: 'mp3',
        audioQuality: '320K',
        label: 'MP3 · 320 kbps',
        url: entry.sourceUrl,
        mime: 'audio/mpeg',
        size: null,
      },
    );
  },

  /** Hides (or shows) a downloaded file in the Bóveda (locked shelf). */
  toggleVault(id) {
    const entry = state.entries.find((item) => item.id === id);
    if (!entry) return;
    patchEntry(id, { vaulted: !entry.vaulted });
  },
};

// A queue left with entries waiting (the app was closed between two
// downloads) starts again by itself; one the reader paused stays paused until
// "Continuar todo". The short delay lets the screens mount first so it is
// their progress bars that repaint.
if (!state.queuePaused && state.entries.some((entry) => entry.status === 'queued')) {
  setTimeout(() => pump(), 800);
}
