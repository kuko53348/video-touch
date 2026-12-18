import test from 'node:test';
import assert from 'node:assert/strict';
import { extractLinks } from '../../src/data/extractLinks.js';

test('extracts URLs and bare video IDs from mixed shared text in order', () => {
  assert.deepEqual(
    extractLinks('Mira este video: https://youtu.be/abcdefghijk.\nLMNOPQRSTUV\nhttps://youtube.com/watch?v=123456789ab'),
    ['https://youtu.be/abcdefghijk', 'LMNOPQRSTUV', 'https://youtube.com/watch?v=123456789ab'],
  );
});

test('removes exact duplicate URLs and bare IDs', () => {
  assert.deepEqual(
    extractLinks('https://youtu.be/abcdefghijk\nabcdefghijk\nhttps://youtu.be/abcdefghijk\nabcdefghijk'),
    ['https://youtu.be/abcdefghijk', 'abcdefghijk'],
  );
});

test('leaves ordinary search text unclassified as links', () => {
  assert.deepEqual(extractLinks('música para estudiar'), []);
});
