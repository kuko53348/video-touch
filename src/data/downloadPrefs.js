// data/downloadPrefs.js — the queue's own settings: how many downloads run at
// once, a speed ceiling, how many times a failed one retries itself, and
// whether the app watches the clipboard for links. Kept in its own key so the
// queue can read it without importing a screen, and every write repaints the
// screens that subscribed (the Descargas settings page and the queue header).
import { getData, saveData } from 'flet-box';

const KEY = 'vt.downloadPrefs.v1';

export const CONCURRENCY_CHOICES = [1, 2, 3, 4, 6, 8];
export const SPEED_CHOICES = [
  { kbps: 0, label: 'Sin límite' },
  { kbps: 1024, label: '1 MB/s' },
  { kbps: 3072, label: '3 MB/s' },
  { kbps: 10240, label: '10 MB/s' },
];
export const RETRY_CHOICES = [0, 1, 2, 3];

const DEFAULTS = { concurrency: 3, speedLimitKbps: 0, autoRetry: 2, clipboardWatch: false };

const clampInt = (value, min, max, fallback) => {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, Math.round(number)));
};

const readStored = () => {
  try {
    return getData(KEY) || {};
  } catch {
    // Storage unavailable (private mode): the defaults still work this session.
    return {};
  }
};

const stored = readStored();

let state = {
  concurrency: clampInt(stored.concurrency, 1, 8, DEFAULTS.concurrency),
  speedLimitKbps: clampInt(stored.speedLimitKbps, 0, 102400, DEFAULTS.speedLimitKbps),
  autoRetry: clampInt(stored.autoRetry, 0, 3, DEFAULTS.autoRetry),
  clipboardWatch: Boolean(stored.clipboardWatch),
};

const listeners = new Set();

export const downloadPrefs = {
  get: () => ({ ...state }),

  subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete (listener);
  },

  /** Merges one or more settings; returns the sanitized result. */
  set(patch = {}) {
    state = {
      concurrency: clampInt(patch.concurrency ?? state.concurrency, 1, 8, state.concurrency),
      speedLimitKbps: clampInt(patch.speedLimitKbps ?? state.speedLimitKbps, 0, 102400, state.speedLimitKbps),
      autoRetry: clampInt(patch.autoRetry ?? state.autoRetry, 0, 3, state.autoRetry),
      clipboardWatch: patch.clipboardWatch === undefined ? state.clipboardWatch : Boolean(patch.clipboardWatch),
    };
    try {
      saveData(KEY, state);
    } catch {
      // Storage unavailable: the value holds for this session.
    }
    for (const listener of [...listeners]) listener({ ...state });
    return { ...state };
  },
};

/** How many download threads (transfers at the same time) may run. */
export const concurrencyNow = () => state.concurrency;

/** Bytes per second the web reader may take, or 0 for no ceiling. */
export const speedLimitBytes = () => (state.speedLimitKbps > 0 ? state.speedLimitKbps * 1024 : 0);

/** Extra attempts a failed transfer gets before it is marked as failed. */
export const autoRetryNow = () => state.autoRetry;

/** Whether the app watches the clipboard for links while it is open. */
export const clipboardWatchOn = () => state.clipboardWatch;
