// data/playlistQueue.js — "Descargar todo": walks a playlist entry by entry,
// analyses each URL, picks the same default format the sheet would preselect
// (720p when it exists, else the best video/audio) and starts it in the normal
// queue. One download at a time so a 50-video list never launches 50 yt-dlp
// processes; the person can stop the run mid-way.
import { downloader } from './downloader.js';
import { defaultChoiceOf } from '../ui/formatSheet.js';

const DONE_STATUSES = new Set(['done', 'error', 'cancelled']);

let running = false;
let cancelled = false;
let currentId = null;
let state = { active: false, done: 0, total: 0, currentTitle: '' };
const listeners = new Set();

const emit = () => {
  const snapshot = { ...state };
  listeners.forEach((listener) => {
    try {
      listener(snapshot);
    } catch {
      // A screen that went away must not stop the queue.
    }
  });
};

const waitFor = (id) =>
  new Promise((resolve) => {
    const current = downloader.entryById(id);
    if (!current || DONE_STATUSES.has(current.status)) {
      resolve(undefined);
      return;
    }
    const unsubscribe = downloader.subscribe(() => {
      const entry = downloader.entryById(id);
      if (!entry || DONE_STATUSES.has(entry.status)) {
        unsubscribe();
        resolve(undefined);
      }
    });
  });

const entryUrl = (entry) => {
  const url = String(entry?.url || '').trim();
  if (/^https?:\/\//i.test(url)) return url;
  if (entry?.id) return `https://www.youtube.com/watch?v=${entry.id}`;
  return '';
};

export const playlistQueue = {
  status: () => ({ ...state }),

  subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete (listener);
  },

  /** Starts the whole list; resolves when the run ends (done, cancelled or empty). */
  async start(entries, { preferredKind = '' } = {}) {
    if (running) return;
    const list = Array.isArray(entries) ? entries.filter((entry) => entryUrl(entry)) : [];
    if (!list.length) return;
    running = true;
    cancelled = false;
    currentId = null;
    state = { active: true, done: 0, total: list.length, currentTitle: '' };
    emit();
    for (const entry of list) {
      if (cancelled) break;
      state.currentTitle = entry.title || '';
      emit();
      try {
        const info = await downloader.analyze(entryUrl(entry));
        if (cancelled) break;
        if (info?.playlist) continue;
        const choice = defaultChoiceOf(info, preferredKind);
        if (!choice) continue;
        const started = downloader.startDownload(info, choice);
        currentId = started?.id || null;
        if (currentId) await waitFor(currentId);
        currentId = null;
      } catch {
        // One video the site refuses must not stop the rest of the list.
      }
      if (!cancelled) {
        state.done += 1;
        emit();
      }
    }
    state = { ...state, active: false, currentTitle: '' };
    running = false;
    currentId = null;
    cancelled = false;
    emit();
  },

  /** Stops after the current item (and cancels its transfer if still running). */
  cancel() {
    cancelled = true;
    if (currentId) downloader.cancelDownload(currentId);
  },
};
