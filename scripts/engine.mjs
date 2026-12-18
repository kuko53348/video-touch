#!/usr/bin/env node
/**
 * Video Touch · motor local de la web (yt-dlp)
 *
 * El navegador no puede ejecutar yt-dlp, así que la web habla con este
 * servidor Node: él resuelve la búsqueda, el enlace (vídeo suelto o lista),
 * los formatos y la descarga (incluido MP3 con ffmpeg). Es el mismo papel que
 * `scripts/engine.mjs` de Box Music, pero aquí todo pasa por el yt-dlp
 * instalado en la máquina. Sin él, la app cae a las instancias públicas.
 *
 *   node scripts/engine.mjs               # http://127.0.0.1:8787
 *   PORT=9000 node scripts/engine.mjs
 *   YTDLP=/ruta/a/yt-dlp node scripts/engine.mjs
 *
 * Endpoints (CORS abierto, solo para localhost):
 *   GET /api/health
 *   GET /api/search?q=...&limit=30
 *   GET /api/info?url=...        vídeo suelto o lista (con todas sus entradas)
 *   GET /api/related?url=...     sugerencias (el mix RD<id> de YouTube)
 *   GET /api/download?src=...    proxy del archivo directo (evita CORS)
 *   GET /api/mp3?url=...&quality=320K
 *   GET /api/job?id=...          % de avance de un merge/mp3 en curso
 */
import http from 'node:http';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { createReadStream, mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const execFileAsync = promisify(execFile);
const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || '127.0.0.1';
const YTDLP = process.env.YTDLP || 'yt-dlp';
const MAX_BUFFER = 96 * 1024 * 1024;
const MAX_SEARCH = 100;
const DEFAULT_SEARCH = 30;

const json = (res, status, payload) => {
  if (res.headersSent) return;
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'access-control-allow-origin': '*',
    'access-control-allow-headers': '*',
    'cache-control': 'no-store',
  });
  res.end(body);
};

// YouTube's web client needs a JS challenge solver that a plain yt-dlp
// install often lacks ("Signature solving failed", 403, "Requested format is
// not available"). The android client still hands out direct URLs, so a
// failed YouTube run is retried once with it instead of surfacing the error.
const YOUTUBE_URL = /(?:youtube\.com|youtu\.be)/i;
const youtubeFallback = (args) =>
  args.some((arg) => YOUTUBE_URL.test(String(arg)))
    ? ['--extractor-args', 'youtube:player_client=android', ...args]
    : null;

const runYtDlpOnce = async(args, timeout) => {
  const { stdout } = await execFileAsync(YTDLP, [...args, '--no-warnings'], {
    maxBuffer: MAX_BUFFER,
    timeout,
  });
  return stdout;
};

const runYtDlp = async(args, timeout = 60000) => {
  try {
    return await runYtDlpOnce(args, timeout);
  } catch (error) {
    const fallback = youtubeFallback(args);
    if (!fallback) throw error;
    return await runYtDlpOnce(fallback, timeout);
  }
};

/**
 * Prepare jobs (merge / mp3): before the response starts, yt-dlp is already
 * working, and the browser asks `/api/job?id=` every few hundred ms to paint a
 * real percentage instead of a stuck 0%. Entries age out on their own.
 */
const jobs = new Map();

const setJob = (id, percent) => {
  if (!id) return;
  jobs.set(id, { percent: Math.max(0, Math.min(100, Math.round(Number(percent) || 0))), updatedAt: Date.now() });
  if (jobs.size > 200) {
    [...jobs.entries()]
      .sort((a, b) => a[1].updatedAt - b[1].updatedAt)
      .slice(0, 100)
      .forEach(([key]) => jobs.delete (key));
  }
};

/**
 * Runs yt-dlp with machine-readable progress lines and reports the combined
 * percentage to a job. `phases` is how many input streams the selector asks
 * for (one for a single file/MP3, two for a video+audio pair): each stream's
 * 0..100% becomes an equal slice of the whole.
 */
const spawnYtDlpWithProgress = (args, timeout, jobId, phases) =>
  new Promise((resolve, reject) => {
    const child = spawn(
      YTDLP,
      [...args, '--no-warnings', '--newline', '--progress-template', 'progress:%(progress._percent_str)s'],
      { stdio: ['ignore', 'pipe', 'pipe'] },
    );
    let stdout = '';
    let stderr = '';
    let completed = 0;
    let maxPhase = 0;
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error('yt-dlp agotó el tiempo'));
    }, timeout);
    child.stdout.on('data', (chunk) => {
      for (const raw of String(chunk).split(/\r?\n/)) {
        const line = raw.trim();
        if (!line) continue;
        const match = line.match(/^progress:\s*([\d.]+)%/);
        if (!match) {
          stdout += `${line}\n`;
          continue;
        }
        const value = Math.min(100, Number(match[1]) || 0);
        if (phases > 1 && value + 5 < maxPhase) {
          completed = Math.min(phases, completed + 1);
          maxPhase = 0;
        }
        maxPhase = Math.max(maxPhase, value);
        setJob(jobId, Math.min(97, ((completed + maxPhase / 100) / phases) * 100));
      }
    });
    child.stderr.on('data', (chunk) => {
      stderr += String(chunk);
    });
    child.on('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) {
        setJob(jobId, 100);
        resolve(stdout);
      } else {
        reject(new Error(stderr.trim() || `yt-dlp terminó con código ${code}`));
      }
    });
  });

const runYtDlpWithProgress = async(args, timeout, jobId, phases = 1) => {
  try {
    return await spawnYtDlpWithProgress(args, timeout, jobId, phases);
  } catch (error) {
    const fallback = youtubeFallback(args);
    if (!fallback) throw error;
    return await spawnYtDlpWithProgress(fallback, timeout, jobId, phases);
  }
};

/** Cached: the binary must exist before the app believes the engine works. */
let versionCache = null;
const ytdlpVersion = async() => {
  if (versionCache !== null) return versionCache;
  try {
    const out = await runYtDlp(['--version'], 8000);
    versionCache = out.trim();
  } catch {
    versionCache = '';
  }
  return versionCache;
};

const bestThumb = (entry) => {
  const list = Array.isArray(entry.thumbnails) ? entry.thumbnails : [];
  const best = [...list].sort((a, b) => (b.width || 0) - (a.width || 0))[0];
  if (best?.url) return best.url;
  if (typeof entry.thumbnail === 'string' && entry.thumbnail) return entry.thumbnail;
  if (entry.id && /^[A-Za-z0-9_-]{11}$/.test(String(entry.id))) {
    return `https://i.ytimg.com/vi/${entry.id}/hqdefault.jpg`;
  }
  return null;
};

const mapEntry = (entry) => ({
  id: entry.id || entry.url || '',
  title: entry.title || '',
  artist: entry.channel || entry.uploader || entry.creator || '',
  duration: Number(entry.duration) || null,
  thumbnail: bestThumb(entry),
  url: entry.webpage_url || entry.url || '',
});

const extToMime = (ext, hasVideo) => {
  const value = String(ext || '').toLowerCase();
  if (value === 'mp4' || value === 'm4v') return hasVideo ? 'video/mp4' : 'audio/mp4';
  if (value === 'm4a') return 'audio/mp4';
  if (value === 'webm') return hasVideo ? 'video/webm' : 'audio/webm';
  if (value === 'mp3') return 'audio/mpeg';
  if (value === 'ogg' || value === 'opus') return `audio/${value === 'ogg' ? 'ogg' : 'opus'}`;
  if (value === '3gp') return 'video/3gpp';
  if (value === 'flac') return 'audio/flac';
  if (value === 'wav') return 'audio/wav';
  return hasVideo ? 'video/mp4' : 'audio/mp4';
};

/** yt-dlp format -> the same stream shape the native plugin returns. */
const streamOf = (format) => {
  const hasVideo = format.vcodec && format.vcodec !== 'none';
  const hasAudio = format.acodec && format.acodec !== 'none';
  const size = Number(format.filesize) > 0
    ? Number(format.filesize)
    : Number(format.filesize_approx) > 0
      ? Number(format.filesize_approx)
      : -1;
  return {
    ytFormatId: String(format.format_id || ''),
    format: String(format.ext || ''),
    mime: extToMime(format.ext, hasVideo),
    bitrate: Math.round(Number(hasVideo ? format.tbr : format.abr) || 0) || null,
    size,
    width: format.width || null,
    height: format.height || null,
    fps: format.fps || null,
    resolution: format.height ? `${format.height}p` : '',
    url: format.url || '',
    hasVideo: !!hasVideo,
    hasAudio: !!hasAudio,
  };
};

const infoOf = (data, fallbackUrl) => {
  const formats = Array.isArray(data.formats) ? data.formats : [];
  const streams = formats
    .filter((format) => format && format.url && (format.acodec !== 'none' || format.vcodec !== 'none'))
    .map(streamOf);
  return {
    kind: 'video',
    id: data.id || '',
    sourceUrl: data.webpage_url || fallbackUrl || '',
    title: data.title || '',
    artist: data.uploader || data.channel || data.creator || '',
    duration: Number(data.duration) || null,
    thumbnail: bestThumb(data),
    audioStreams: streams.filter((stream) => !stream.hasVideo && stream.hasAudio),
    videoStreams: streams.filter((stream) => stream.hasVideo && stream.hasAudio),
    videoOnlyStreams: streams.filter((stream) => stream.hasVideo && !stream.hasAudio),
  };
};

const playlistOf = (data) => {
  const entries = Array.isArray(data.entries) ? data.entries.filter((entry) => entry && (entry.id || entry.url)) : [];
  return {
    kind: 'playlist',
    id: data.id || '',
    sourceUrl: data.webpage_url || '',
    title: data.title || 'Lista',
    artist: data.channel || data.uploader || '',
    itemCount: entries.length,
    entries: entries.map(mapEntry),
  };
};

const handleInfo = async(url) => {
  if (!url) throw new Error('falta el enlace');
  const out = await runYtDlp(['-J', '--flat-playlist', url], 90000);
  const data = JSON.parse(out);
  if (data._type === 'playlist' || (Array.isArray(data.entries) && !data.formats)) {
    return playlistOf(data);
  }
  return infoOf(data, url);
};

const handleSearch = async(query, limit) => {
  if (!query) return [];
  const count = Math.min(Math.max(Number(limit) || DEFAULT_SEARCH, 1), MAX_SEARCH);
  const out = await runYtDlp(['-J', '--flat-playlist', `ytsearch${count}:${query}`], 60000);
  const data = JSON.parse(out);
  return (Array.isArray(data.entries) ? data.entries : []).map(mapEntry).filter((item) => item.id && item.title);
};

const youtubeIdOf = (input) => {
  const text = String(input || '');
  const match = text.match(/(?:v=|youtu\.be\/|\/shorts\/|\/embed\/)([A-Za-z0-9_-]{11})/);
  if (match) return match[1];
  if (/^[A-Za-z0-9_-]{11}$/.test(text)) return text;
  return '';
};

/**
 * "Más sugerencias": YouTube's own auto-mix (`list=RD<id>`) is a playlist,
 * yt-dlp reads it flat and every entry comes back in order (minus the video
 * being watched). No separate recommendation API to break.
 */
const handleRelated = async(input, limit) => {
  const id = youtubeIdOf(input);
  if (!id) return [];
  const mixUrl = `https://www.youtube.com/watch?v=${id}&list=RD${id}`;
  const out = await runYtDlp(['-J', '--flat-playlist', mixUrl], 90000);
  const data = JSON.parse(out);
  const entries = Array.isArray(data.entries) ? data.entries : [];
  const cap = Math.min(Math.max(Number(limit) || 20, 1), 50);
  return entries
    .map(mapEntry)
    .filter((item) => item.id && item.title && item.id !== id)
    .slice(0, cap);
};

/** Copies a remote media URL through to the browser (no CORS on googlevideo). */
const proxyDownload = async(res, src, name, contentType) => {
  if (!/^https?:\/\//i.test(src)) {
    json(res, 400, { ok: false, error: 'src inválido' });
    return;
  }
  const upstream = await fetch(src, { redirect: 'follow' });
  if (!upstream.ok || !upstream.body) {
    json(res, 502, { ok: false, error: `origen ${upstream.status}` });
    return;
  }
  const headers = {
    'content-type': contentType || upstream.headers.get('content-type') || 'application/octet-stream',
    'access-control-allow-origin': '*',
    'cache-control': 'no-store',
  };
  const length = upstream.headers.get('content-length');
  if (length) headers['content-length'] = length;
  if (name) headers['content-disposition'] = `attachment; filename="${String(name).replace(/"/g, '')}"`;
  res.writeHead(200, headers);
  const reader = upstream.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!res.write(Buffer.from(value))) {
      await new Promise((resolve) => res.once('drain', resolve));
    }
  }
  res.end();
};

/**
 * One yt-dlp run that writes a single merged/remuxed file into a temp dir
 * (video+audio -> MP4, e.g. for the in-app player or a "Vídeo con sonido"
 * choice), then streams that file out. The selector is yt-dlp's own -f.
 */
const mergeDownload = async(res, url, selector, name, contentType, jobId = '') => {
  if (!url) {
    json(res, 400, { ok: false, error: 'falta url' });
    return;
  }
  const dir = mkdtempSync(path.join(os.tmpdir(), 'vt-merge-'));
  try {
    const outTemplate = path.join(dir, 'media.%(ext)s');
    const args = ['--no-playlist', '--merge-output-format', 'mp4', '-o', outTemplate];
    if (selector) args.push('-f', selector);
    args.push(url);
    const phases = String(selector || '').includes('+') ? 2 : 1;
    await runYtDlpWithProgress(args, 900000, jobId, phases);
    // A retried run can leave fragments from the first attempt in the temp
    // dir: prefer the finished muxed file, never a .part or a bare fragment.
    const files = readdirSync(dir)
      .map((entry) => path.join(dir, entry))
      .filter((entry) => statSync(entry).isFile() && !/\.(part|ytdl)$/.test(entry));
    const file =
      files.find((entry) => path.basename(entry) === 'media.mp4') ||
      files.find((entry) => path.basename(entry) === 'media.webm') ||
      files.find((entry) => !/\.f\d+\./.test(path.basename(entry))) ||
      files[0];
    if (!file) throw new Error('yt-dlp no creó el archivo');
    const size = statSync(file).size;
    const headers = {
      'content-type': contentType || 'video/mp4',
      'content-length': size,
      'accept-ranges': 'none',
      'access-control-allow-origin': '*',
      'cache-control': 'no-store',
    };
    if (name) headers['content-disposition'] = `attachment; filename="${String(name).replace(/"/g, '')}"`;
    res.writeHead(200, headers);
    const stream = createReadStream(file);
    await new Promise((resolve) => {
      stream.on('error', resolve);
      res.on('close', resolve);
      stream.on('end', resolve);
      stream.pipe(res);
    });
    stream.destroy();
    rmSync(dir, { recursive: true, force: true });
  } catch (error) {
    rmSync(dir, { recursive: true, force: true });
    json(res, 500, { ok: false, error: String(error?.message || error) });
  }
};

/** yt-dlp converts to MP3 with ffmpeg into a temp dir, then streams it out. */
const mp3Download = async(res, url, quality, jobId = '') => {
  if (!url) {
    json(res, 400, { ok: false, error: 'falta url' });
    return;
  }
  const safeQuality = /^\d+K$/i.test(String(quality || '')) ? String(quality).toUpperCase() : '320K';
  const dir = mkdtempSync(path.join(os.tmpdir(), 'vt-mp3-'));
  try {
    const outTemplate = path.join(dir, 'audio.%(ext)s');
    await runYtDlpWithProgress(
      ['--no-playlist', '-x', '--audio-format', 'mp3', '--audio-quality', safeQuality, '-o', outTemplate, url],
      600000,
      jobId,
      1,
    );
    const file = readdirSync(dir).map((name) => path.join(dir, name)).find((name) => name.endsWith('.mp3'));
    if (!file) throw new Error('yt-dlp no creó el MP3');
    const size = statSync(file).size;
    res.writeHead(200, {
      'content-type': 'audio/mpeg',
      'content-length': size,
      'content-disposition': 'attachment; filename="audio.mp3"',
      'access-control-allow-origin': '*',
      'cache-control': 'no-store',
    });
    const stream = createReadStream(file);
    await new Promise((resolve, reject) => {
      stream.on('error', reject);
      res.on('close', resolve);
      stream.on('end', resolve);
      stream.pipe(res);
    });
    stream.destroy();
    rmSync(dir, { recursive: true, force: true });
  } catch (error) {
    rmSync(dir, { recursive: true, force: true });
    json(res, 500, { ok: false, error: String(error?.message || error) });
  }
};

const server = http.createServer(async(req, res) => {
  const parsed = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const query = parsed.searchParams;
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': '*',
      'access-control-allow-methods': 'GET, OPTIONS',
    });
    res.end();
    return;
  }
  try {
    if (parsed.pathname === '/api/health') {
      const version = await ytdlpVersion();
      json(res, version ? 200 : 503, { ok: !!version, ytdlp: version });
      return;
    }
    if (parsed.pathname === '/api/search') {
      const items = await handleSearch(query.get('q') || '', query.get('limit'));
      json(res, 200, { ok: true, items });
      return;
    }
    if (parsed.pathname === '/api/related') {
      const items = await handleRelated(query.get('url') || query.get('id') || '', query.get('limit'));
      json(res, 200, { ok: true, items });
      return;
    }
    if (parsed.pathname === '/api/info' || parsed.pathname === '/api/playlist') {
      const info = await handleInfo(query.get('url') || '');
      json(res, 200, { ok: true, ...info });
      return;
    }
    if (parsed.pathname === '/api/download') {
      await proxyDownload(res, query.get('src') || '', query.get('name') || '', query.get('type') || '');
      return;
    }
    if (parsed.pathname === '/api/job') {
      const job = jobs.get(query.get('id') || '');
      json(res, 200, { ok: true, percent: job?.percent ?? 0 });
      return;
    }
    if (parsed.pathname === '/api/mp3') {
      await mp3Download(res, query.get('url') || '', query.get('quality') || '', query.get('job') || '');
      return;
    }
    if (parsed.pathname === '/api/merge') {
      await mergeDownload(
        res,
        query.get('url') || '',
        query.get('selector') || '',
        query.get('name') || '',
        query.get('type') || '',
        query.get('job') || '',
      );
      return;
    }
    json(res, 404, { ok: false, error: 'no existe' });
  } catch (error) {
    json(res, 500, { ok: false, error: String(error?.message || error) });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`[video-touch engine] http://${HOST}:${PORT}`);
});
