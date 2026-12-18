// data/playbackLog.js - the media failures worth remembering.
//
// YouTube hands out streams the WebView sometimes refuses (media error 4,
// "Format error") on one device and plays on another, and the reason is
// gone as soon as the page changes. Each failure is kept with what a future
// session needs to reproduce it: the video, the format, the media error,
// the element state and the host - never the signed URL, which is long,
// expires and carries the account's token.
import { getData, saveData } from 'flet-box';

const KEY = 'vt.playback-log.v1';
const MAX = 40;

const read = () => {
  try {
    const stored = getData(KEY);
    return Array.isArray(stored?.entries) ? stored.entries : [];
  } catch {
    return [];
  }
};

const hostOf = (url) => {
  try {
    return new URL(String(url || '')).host;
  } catch {
    return '';
  }
};

export const playbackLog = {
  /** Keeps one failure (the newest first) and returns it. */
  record(failure) {
    const entry = {
      at: new Date().toISOString(),
      videoId: String(failure?.videoId || ''),
      title: String(failure?.title || '').slice(0, 80),
      element: String(failure?.element || ''),
      stream: String(failure?.stream || '').slice(0, 80),
      error: failure?.error ?? null,
      errorText: String(failure?.errorText || '').slice(0, 160),
      network: failure?.network ?? null,
      ready: failure?.ready ?? null,
      host: hostOf(failure?.url),
      action: String(failure?.action || ''),
    };
    const entries = [entry, ...read()].slice(0, MAX);
    try {
      saveData(KEY, { entries });
    } catch {
      // Storage full or unavailable: the failure still shows on screen.
    }
    return entry;
  },

  entries: () => read(),

  /** The whole log as lines, ready to paste in a chat. */
  text() {
    const entries = read();
    if (!entries.length) return 'Sin errores de reproducción registrados.';
    return entries
      .map((entry) =>
        [
          entry.at,
          entry.videoId,
          entry.element,
          entry.stream,
          entry.error !== null ? `error ${entry.error}` : '',
          entry.errorText,
          entry.network !== null ? `red ${entry.network}` : '',
          entry.ready !== null ? `listo ${entry.ready}` : '',
          entry.host,
          entry.action ? `-> ${entry.action}` : '',
        ]
          .filter(Boolean)
          .join(' · '),
      )
      .join('\n');
  },

  clear() {
    try {
      saveData(KEY, { entries: [] });
    } catch {
      // Nothing stored.
    }
  },
};
