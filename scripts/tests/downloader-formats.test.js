import assert from 'node:assert/strict';
import test from 'node:test';

// Every format the sheet can offer must survive the whole trip: choice ->
// queue entry -> persisted fields -> rebuilt choice -> the native call that
// produces a file. A format that throws somewhere in that chain is a bug the
// reader finds after waiting for a download.

const storage = new Map();
const localStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: (key) => storage.delete (key),
};
const calls = [];
const nativePlugin = {
  addListener: () => ({ remove: () => {} }),
  downloadUrl: async(args) => {
    calls.push({ method: 'downloadUrl', args });
    return { path: `/files/${args.fileName}`, size: 1000 };
  },
  ytDownload: async(args) => {
    calls.push({ method: 'ytDownload', args });
    return { path: `/files/${args.fileName}.mp4`, size: 1000 };
  },
  mux: async(args) => {
    calls.push({ method: 'mux', args });
    return { path: `/files/${args.fileName}`, size: 1000 };
  },
  pause: () => {},
  cancel: () => {},
};

globalThis.localStorage = localStorage;
globalThis.window = {
  localStorage,
  addEventListener: () => {},
  Capacitor: { Plugins: { NewPipe: nativePlugin } },
};

const { saveData } = await import('flet-box');
saveData('vt.downloads.v1', { entries: [], queuePaused: false });
const { downloader, formatChoicesOf } = await import('../../src/data/downloader.js?formats-regression');

// A NewPipe-shaped answer: picture and sound apart, one muxed file, one
// audio-only stream, and the itag ids yt-dlp needs for a merged pair.
const info = {
  id: 'abcdefghijk',
  title: 'Vídeo de prueba',
  duration: 120,
  sourceUrl: 'https://www.youtube.com/watch?v=abcdefghijk',
  audioStreams: [{ format: 'm4a', mime: 'audio/mp4', bitrate: 128, size: 1000, url: 'https://x/audio', ytFormatId: '140' }],
  videoStreams: [{ resolution: '360p', height: 360, mime: 'video/mp4', bitrate: 500, size: 2000, url: 'https://x/muxed', ytFormatId: '18' }],
  videoOnlyStreams: [{ resolution: '720p', height: 720, mime: 'video/mp4', bitrate: 900, size: 3000, url: 'https://x/720', ytFormatId: '136' }],
};

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const downloadOne = async(choice) => {
  const entry = downloader.startDownload(info, choice);
  for (let i = 0; i < 20 && downloader.entryById(entry.id)?.status !== 'done'; i++) await settle();
  return downloader.entryById(entry.id);
};

test('every offered format kind is produced by its own native path', async() => {
  const choices = formatChoicesOf(info, { canMp3: true, canMerge: true });
  assert.ok(choices.audioOptions.length > 0, 'audio option');
  assert.ok(choices.videoOptions.length > 0, 'muxed video option');
  assert.ok(choices.hdOptions.length > 0, 'merged HD option');
  assert.ok(choices.mp3Options.length > 0, 'MP3 option');

  calls.length = 0;
  const audio = await downloadOne(choices.audioOptions[0]);
  assert.equal(audio.status, 'done');
  assert.equal(calls.at(-1).method, 'downloadUrl');
  assert.equal(calls.at(-1).args.url, 'https://x/audio');

  const video = await downloadOne(choices.videoOptions[0]);
  assert.equal(video.status, 'done');
  assert.equal(calls.at(-1).method, 'downloadUrl');
  assert.equal(calls.at(-1).args.url, 'https://x/muxed');

  // A pair with direct URLs is merged natively: no yt-dlp process, and it
  // works even when YouTube breaks the yt-dlp client (it does).
  const hd = await downloadOne(choices.hdOptions[0]);
  assert.equal(hd.status, 'done');
  // The mux got the picture and the sound it downloaded, in that order.
  assert.equal(calls.at(-1).method, 'mux');
  assert.match(String(calls.at(-1).args.videoPath), /video\.mp4$/);
  assert.match(String(calls.at(-1).args.audioPath), /audio\.m4a$/);
  assert.deepEqual(
    calls.slice(-3, -1).map((call) => call.args.url),
    ['https://x/720', 'https://x/audio'],
  );

  const mp3 = await downloadOne(choices.mp3Options[0]);
  assert.equal(mp3.status, 'done');
  assert.equal(calls.at(-1).method, 'ytDownload');
  assert.equal(calls.at(-1).args.audioFormat, 'mp3');
});

test('a manifest URL never reaches the mux and a queued HD entry survives a restart', async() => {
  calls.length = 0;
  // A pair whose URLs are HLS manifests: the native mux cannot read them,
  // so the download must take the yt-dlp path with the format pair.
  const manifestPair = {
    kind: 'hd',
    label: 'HD 1080p',
    mime: 'video/mp4',
    videoStream: { url: 'https://manifest.googlevideo.com/api/manifest/hls_video' },
    audioStream: { url: 'https://manifest.googlevideo.com/api/manifest/hls_audio' },
    ytFormatId: '137',
    ytPair: '137+140',
  };
  const manifestEntry = await downloadOne(manifestPair);
  assert.equal(manifestEntry.status, 'done');
  assert.equal(calls.at(-1).method, 'ytDownload');
  assert.equal(calls.at(-1).args.formatId, '137+140');

  // A transfer cut by the app closing is restored as an error but keeps
  // everything its retry needs (the fields choiceOfEntry rebuilds).
  window.Capacitor.Plugins.NewPipe = {
    ...nativePlugin,
    downloadUrl: () => new Promise(() => {}),
  };
  const choices = formatChoicesOf(info, { canMerge: true });
  const stuck = downloader.startDownload(info, choices.hdOptions[0]);
  window.Capacitor.Plugins.NewPipe = nativePlugin;

  const reloaded = await import('../../src/data/downloader.js?formats-regression-reload');
  const restored = reloaded.downloader.entryById(stuck.id);
  assert.ok(restored, 'entry survives the restart');
  assert.equal(restored.status, 'error');
  assert.match(String(restored.error), /Se interrumpió/);
  assert.equal(restored.hdVideoUrl, 'https://x/720');
  assert.equal(restored.hdAudioUrl, 'https://x/audio');
  assert.equal(restored.ytPair, '136+140');
});

test('playable never hands an HLS manifest to the player', async() => {
  window.Capacitor.Plugins.NewPipe = {
    ...nativePlugin,
    info: async() => ({
      videoStreams: [{ mime: 'video/mp4', url: 'https://manifest.googlevideo.com/api/manifest/hls_muxed' }],
      videoOnlyStreams: [],
      audioStreams: [],
    }),
    ytInfo: async() => { throw new Error('sin formato'); },
    ytDownload: async() => ({ path: '/files/prepared.mp4' }),
  };
  const result = await downloader.playable({ id: 'abcdefghijk', title: 'X', duration: 60 });
  window.Capacitor.Plugins.NewPipe = nativePlugin;
  assert.equal(result.kind, 'video');
  assert.equal(result.src, '/files/prepared.mp4');
  assert.equal(result.videoSrc, undefined);
});
