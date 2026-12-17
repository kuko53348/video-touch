// data/playlistQueue.js — bulk download of a whole list ("Descargar todo"):
// a pool of workers, as many as the download settings' threads, walks the
// entries in order, analyses each URL, picks the same default format the
// sheet would preselect (720p when it exists, else the best video/audio) and
// hands it to the normal queue. Unlike the one-at-a-time first version this
// respects the thread count; the run can be paused (no new items are assigned
// and the transfers that can be held are paused where they are), resumed or
// stopped for good.
import { downloader } from './downloader.js';
import { concurrencyNow } from './downloadPrefs.js';
import { defaultChoiceOf } from '../ui/formatSheet.js';

const DONE_STATUSES = new Set(['done', 'error', 'cancelled']);

let running = false;
let cancelled = false;
let paused = false;
let pauseWaiters = [];
// The entries currently being transferred (or waiting their slot): pause and
// stop touch only these, never the rest of the queue.
const activeIds = new Set();

let state = { active: false, paused: false, done: 0, total: 0, failed: 0, threads: 1, currentTitle: '' };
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

const wakePaused = () => {
  const waiters = pauseWaiters;
  pauseWaiters = [];
  for (const wake of waiters) wake();
};

/** Waits while the run is paused (released by resume() or cancel()). */
const holdWhilePaused = async() => {
  while (paused && !cancelled && running) {
    await new Promise((resolve) => pauseWaiters.push(resolve));
  }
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

const workerLoop = async(list, nextRef, preferredKind) => {
  for (;;) {
    await holdWhilePaused();
    if (cancelled) return;
    const index = nextRef.index++;
    if (index >= list.length) return;
    const entry = list[index];
    state.currentTitle = entry.title || '';
    emit();
    let failed = false;
    try {
      const info = await downloader.analyze(entryUrl(entry));
      await holdWhilePaused();
      if (cancelled) return;
      if (!info?.playlist) {
        const choice = defaultChoiceOf(info, preferredKind);
        if (choice) {
          const started = downloader.startDownload(info, choice);
          if (started?.id) {
            activeIds.add(started.id);
            await waitFor(started.id);
            activeIds.delete (started.id);
          }
        } else {
          failed = true;
        }
      } else {
        failed = true;
      }
    } catch {
      failed = true;
    }
    if (cancelled) return;
    if (failed) state.failed += 1;
    state.done += 1;
    emit();
  }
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
    paused = false;
    activeIds.clear();
    pauseWaiters = [];
    const threads = Math.max(1, Math.min(concurrencyNow(), list.length));
    state = { active: true, paused: false, done: 0, total: list.length, failed: 0, threads, currentTitle: '' };
    emit();
    try {
      const nextRef = { index: 0 };
      await Promise.all(
        Array.from({ length: threads }, () => workerLoop(list, nextRef, preferredKind)),
      );
    } finally {
      activeIds.clear();
      running = false;
      paused = false;
      pauseWaiters = [];
      state = { ...state, active: false, paused: false, currentTitle: '' };
      emit();
    }
  },

  /** Holds the run: stops assigning entries and pauses the current transfers. */
  pause() {
    if (!running || paused) return;
    paused = true;
    state = { ...state, paused: true };
    for (const id of activeIds) {
      const entry = downloader.entryById(id);
      if (entry?.status === 'downloading' || entry?.status === 'queued') downloader.pauseDownload(id);
    }
    emit();
  },

  /** Continues a paused run from where it was. */
  resume() {
    if (!running || !paused) return;
    paused = false;
    state = { ...state, paused: false };
    for (const id of activeIds) {
      const entry = downloader.entryById(id);
      if (entry?.status === 'paused') downloader.resumeDownload(id);
    }
    wakePaused();
    emit();
  },

  /** Stops the run for good: cancels the current transfers and starts no more. */
  cancel() {
    if (!running) return;
    cancelled = true;
    paused = false;
    state = { ...state, paused: false };
    wakePaused();
    for (const id of [...activeIds]) downloader.cancelDownload(id);
    emit();
  },
};
