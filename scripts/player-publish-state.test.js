import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('publish-state updates never rebuild the media player subtree', async() => {
  const source = await readFile(new URL('../src/screens/PlayerScreen.js', import.meta.url), 'utf8');
  const paint = source.slice(source.indexOf('const paint'), source.indexOf('const unsubscribe'));

  assert.match(source, /const mediaHost = Container/);
  assert.match(source, /children:\s*\[\s*screenHeader\('Reproductor', null\),\s*mediaHost,/);
  assert.match(paint, /statusHost\.update/);
  assert.match(paint, /actionsHost\.update/);
  assert.doesNotMatch(paint, /mediaHost|Video\(|Audio\(/);
});
