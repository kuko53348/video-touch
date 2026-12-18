import assert from 'node:assert/strict';
import test from 'node:test';

const storage = new Map();
const localStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: (key) => storage.delete (key),
};
let finishPublish;
const publishCalls = [];
const nativePlugin = {
  publish: (file) => {
    publishCalls.push(file);
    return new Promise((resolve, reject) => {
      finishPublish = { resolve, reject };
    });
  },
};

globalThis.localStorage = localStorage;
globalThis.window = {
  localStorage,
  addEventListener: () => {},
  Capacitor: { Plugins: { NewPipe: nativePlugin } },
};

const { saveData } = await import('flet-box');
const download = {
  id: 'authorized-download',
  status: 'done',
  path: '/private/video-touch/authorized.mp4',
  kind: 'video',
  publishing: false,
};
saveData('vt.downloads.v1', { entries: [download], queuePaused: false });
const { downloader } = await import('../src/data/downloader.js?publish-regression');

test('publish emits loading, persists errors, retries and deduplicates requests', async() => {
  const updates = [];
  const unsubscribe = downloader.subscribe((state) => updates.push(state.entries[0]));

  const first = downloader.publish(download.id);
  const duplicate = downloader.publish(download.id);
  assert.equal(publishCalls.length, 0);
  await Promise.resolve();
  assert.equal(publishCalls.length, 1);
  assert.equal(downloader.entryById(download.id).publishing, true);

  finishPublish.reject(new Error('Permission denied'));
  await assert.rejects(first, /Permission denied/);
  await assert.rejects(duplicate, /Permission denied/);
  assert.equal(downloader.entryById(download.id).publishing, false);
  assert.equal(downloader.entryById(download.id).publishError, 'Permission denied');
  assert.ok(updates.some((entry) => entry.publishing));
  assert.ok(updates.some((entry) => entry.publishError === 'Permission denied'));

  nativePlugin.publish = async() => ({ uri: 'content://downloads/authorized.mp4' });
  await downloader.publish(download.id);
  assert.equal(downloader.entryById(download.id).publishing, false);
  assert.equal(downloader.entryById(download.id).publishError, null);
  assert.equal(downloader.entryById(download.id).published, 'content://downloads/authorized.mp4');
  await downloader.publish(download.id);
  assert.equal(publishCalls.length, 1);

  unsubscribe();
});

test('a synchronous native publish error can be retried', async() => {
  saveData('vt.downloads.v1', { entries: [download], queuePaused: false });
  const { downloader: retryDownloader } = await import('../src/data/downloader.js?publish-sync-error');
  nativePlugin.publish = () => {
    throw new Error('Native bridge failed');
  };

  await assert.rejects(retryDownloader.publish(download.id), /Native bridge failed/);
  assert.equal(retryDownloader.entryById(download.id).publishing, false);
  assert.equal(retryDownloader.entryById(download.id).publishError, 'Native bridge failed');

  nativePlugin.publish = async() => ({ uri: 'content://downloads/retried.mp4' });
  await retryDownloader.publish(download.id);
  assert.equal(retryDownloader.entryById(download.id).published, 'content://downloads/retried.mp4');
});

test('an interrupted publish restores as an error instead of a permanent spinner', async() => {
  saveData('vt.downloads.v1', {
    entries: [{ ...download, publishing: true }],
    queuePaused: false,
  });
  const { downloader: restoredDownloader } = await import('../src/data/downloader.js?publish-recovery');
  const restored = restoredDownloader.entryById(download.id);
  assert.equal(restored.publishing, false);
  assert.equal(restored.publishError, 'El guardado se interrumpió al cerrar la app.');
});
