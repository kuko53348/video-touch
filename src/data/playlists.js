// data/playlists.js — the lists (playlists) opened from a link, remembered:
// the "Listas" screen lists them so a list can be seen again later and
// downloaded whole without pasting the link a second time. Only metadata and
// the entry list are kept (same fields Home already uses to draw the rows).
import { getData, saveData } from 'flet-box';

const KEY = 'vt.playlists.v1';

const readStored = () => {
  try {
    const stored = getData(KEY);
    return Array.isArray(stored?.items) ? stored.items : [];
  } catch {
    // Storage unavailable: the session list still works.
    return [];
  }
};

let items = readStored();
const listeners = new Set();

const save = () => {
  try {
    saveData(KEY, { items });
  } catch {
    // Storage unavailable: keep the in-session list.
  }
};

const emit = () => {
  for (const listener of [...listeners]) listener({ items: [...items] });
};

// A playlist the Listas screen asked Home to open; consumed once on mount.
let pending = null;

export const playlists = {
  all: () => [...items],

  subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete (listener);
  },

  byId(id) {
    return items.find((item) => item.id === id) || null;
  },

  /** Remembers a viewed list (latest first; the same link replaces its row). */
  remember(playlist) {
    const sourceUrl = String(playlist?.sourceUrl || '').trim();
    const entries = Array.isArray(playlist?.entries) ? playlist.entries : [];
    if (!sourceUrl || !entries.length) return null;
    const record = {
      id: playlist.id || sourceUrl,
      sourceUrl,
      title: playlist.title || 'Lista',
      artist: playlist.artist || '',
      itemCount: Number(playlist.itemCount) || entries.length,
      entries: entries.map((entry) => ({
        id: entry.id || '',
        title: entry.title || '',
        artist: entry.artist || '',
        duration: entry.duration ?? null,
        thumbnail: entry.thumbnail || null,
        url: entry.url || (entry.id ? `https://www.youtube.com/watch?v=${entry.id}` : ''),
      })),
      savedAt: Date.now(),
    };
    items = [record, ...items.filter((item) => item.sourceUrl !== sourceUrl)].slice(0, 20);
    save();
    emit();
    return record;
  },

  remove(id) {
    const next = items.filter((item) => item.id !== id);
    if (next.length === items.length) return;
    items = next;
    save();
    emit();
  },

  /** Asks Home to open this list on its next mount. */
  open(id) {
    pending = this.byId(id);
  },

  takePending() {
    const found = pending;
    pending = null;
    return found;
  },
};
