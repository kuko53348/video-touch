// data/linkGrabber.js — everything about getting a link into the app without
// typing it: pull every link out of a block of text (a share message, several
// lines, a whole page), read the clipboard once on demand, and — when the
// reader turns it on — watch the clipboard for new links while the app is open.
//
// The watcher is deliberately quiet: it only surfaces a link it has not
// already offered, it stops for good the first time the browser denies the
// read (no prompt loop), and it never replaces what the person is typing.
import { clipboardWatchOn } from './downloadPrefs.js';

/** A YouTube id on its own: the short form people paste instead of a link. */
const BARE_ID = /^[A-Za-z0-9_-]{11}$/;

/** Trailing punctuation that belongs to the sentence, not to the link. */
const trimTrailing = (value) => String(value || '').replace(/[)\].,;:!?»”"'<>]+$/g, '');

/**
 * Every link in a text, in order and without duplicates. Handles a share
 * message ("Mira esto https://youtu.be/…"), several links on separate lines,
 * and a bare 11-character id on its own line.
 */
export const extractLinks = (text) => {
  const raw = String(text || '');
  const found = [];
  const seen = new Set();
  const add = (value) => {
    const link = trimTrailing(value);
    if (!link || seen.has(link)) return;
    seen.add(link);
    found.push(link);
  };
  for (const match of raw.matchAll(/https?:\/\/[^\s<>"'`]+/gi)) add(match[0]);
  if (!found.length) {
    for (const line of raw.split(/\r?\n/)) {
      const candidate = line.trim();
      if (BARE_ID.test(candidate)) add(candidate);
    }
  }
  if (!found.length && BARE_ID.test(raw.trim())) add(raw.trim());
  return found;
};

/** The clipboard's text, or an error the caller can show as a hint. */
export const readClipboard = async() => {
  const clipboard = typeof navigator !== 'undefined' ? navigator.clipboard : null;
  if (!clipboard?.readText) {
    throw new Error('Este navegador no deja leer el portapapeles: pega el enlace con el teclado.');
  }
  try {
    return String(await clipboard.readText());
  } catch {
    throw new Error('El navegador pidió permiso para el portapapeles y no lo dio: pega el enlace con el teclado.');
  }
};

/** Whether a watch can even be attempted here (no point polling a dead API). */
export const canWatchClipboard = () =>
  typeof navigator !== 'undefined' && typeof navigator.clipboard?.readText === 'function';

const listeners = new Set();
// The last link the clipboard offered and nobody has used yet. Empty means
// there is nothing to show.
let pending = '';
// The link the reader already accepted (or dismissed): never offered twice.
let consumed = '';
let supported = canWatchClipboard();
let timer = null;

const emit = () => {
  for (const listener of [...listeners]) {
    try {
      listener({ pending, supported });
    } catch {
      // A screen that went away must not stop the watcher.
    }
  }
};

const poll = async() => {
  if (!pending && !clipboardWatchOn()) return;
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
  try {
    const link = extractLinks(await readClipboard())[0] || '';
    if (link && link !== consumed && link !== pending) {
      pending = link;
      emit();
    }
  } catch {
    // Denied or gone: stop polling instead of asking again every few seconds.
    supported = false;
    stopWatch();
    emit();
  }
};

const stopWatch = () => {
  if (timer) clearInterval(timer);
  timer = null;
};

/**
 * The clipboard inbox the screens read: `get()` is the link waiting to be
 * used, `take()` hands it over, `dismiss()` forgets it.
 */
export const clipboardInbox = {
  get: () => pending,
  isSupported: () => supported,

  subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete (listener);
  },

  /** The reader used (or dismissed) the offer: it will not come back. */
  dismiss() {
    consumed = pending;
    pending = '';
    emit();
  },

  /** Reads the clipboard right now, for the "Pegar" action. */
  async read() {
    const links = extractLinks(await readClipboard());
    if (links.length) consumed = links[0];
    return links;
  },

  /**
   * Starts the monitor when the setting is on and stops it when it is off.
   * Safe to call on every boot, every settings change and every mount.
   */
  sync() {
    supported = supported && canWatchClipboard();
    if (!clipboardWatchOn() || !supported) {
      stopWatch();
      return;
    }
    if (timer) return;
    timer = setInterval(() => void poll(), 2500);
    void poll();
  },
};
