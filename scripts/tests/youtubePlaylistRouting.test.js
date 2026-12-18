import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { extractLinks } from '../../src/data/extractLinks.js';

const homeSource = await readFile(new URL('../../src/screens/HomeScreen.js', import.meta.url), 'utf8');
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
});
const { looksLikePlaylist } = await import('../../src/data/downloader.js');

test('shared playlist URLs keep their list id and are recognized as playlists', () => {
  const playlistUrl = 'https://www.youtube.com/playlist?list=PLabcdefghijk0123456789';
  assert.deepEqual(extractLinks(`Mira esta lista:\n${playlistUrl}`), [playlistUrl]);
  assert.equal(looksLikePlaylist(playlistUrl), true);
});

test('shared text uses the same router as pasted text', () => {
  const sharedHandler = homeSource.slice(homeSource.indexOf('const useShared'), homeSource.indexOf('const pendingShared'));
  assert.match(sharedHandler, /submitHero\(\)/);
  assert.doesNotMatch(sharedHandler, /analyze\(text\)/);
});

test('multi-link batches remember playlists and surface the full-list action', () => {
  const batchHandler = homeSource.slice(homeSource.indexOf('const queueBatch'), homeSource.indexOf('const urlField'));
  assert.match(batchHandler, /if \(result\?\.playlist\)/);
  assert.match(batchHandler, /playlists\.remember\(\{\s*\.\.\.result\.playlist,[\s\S]*sourceUrl: result\.playlist\.sourceUrl \|\| link/);
  assert.match(batchHandler, /if \(!firstPlaylist\) firstPlaylist = saved/);
  assert.match(batchHandler, /paintPlaylist\(firstPlaylist\)/);
  assert.match(batchHandler, /usa «Descargar todo» abajo/);
  assert.doesNotMatch(batchHandler, /result\?\.playlist \? null/);
});
