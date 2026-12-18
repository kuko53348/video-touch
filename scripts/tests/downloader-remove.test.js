import assert from 'node:assert/strict';
import test from 'node:test';

const storage = new Map();
const localStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: (key) => storage.delete (key),
};
const cancelled = [];
const pausedTransfers = [];
const nativePlugin = {
  downloadUrl: () => new Promise(() => {}),
  pause: ({ id }) => pausedTransfers.push(id),
  cancel: ({ id }) => cancelled.push(id),
};

globalThis.localStorage = localStorage;
globalThis.window = {
  localStorage,
  addEventListener: () => {},
  Capacitor: { Plugins: { NewPipe: nativePlugin } },
};

const { saveData } = await import('flet-box');
saveData('vt.downloads.v1', { entries: [], queuePaused: false });
const { downloader } = await import('../../src/data/downloader.js?paused-remove-regression');

test('removing a paused native transfer cancels it before deleting its entry', () => {
  const entry = downloader.startDownload(
    { id: 'source-video', title: 'Prueba', sourceUrl: 'https://example.test/video' },
    { kind: 'video', label: '360p', mime: 'video/mp4', url: 'https://example.test/video.mp4' },
  );
  assert.equal(downloader.entryById(entry.id).status, 'downloading');

  downloader.pauseDownload(entry.id);
  assert.deepEqual(pausedTransfers, [entry.id]);
  assert.equal(downloader.entryById(entry.id).status, 'paused');

  downloader.removeEntry(entry.id);
  assert.deepEqual(cancelled, [entry.id]);
  assert.equal(downloader.entryById(entry.id), null);
});
