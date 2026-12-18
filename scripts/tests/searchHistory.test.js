import test from 'node:test';
import assert from 'node:assert/strict';
import { clearSearchHistory, recordSearch, selectSearch } from '../../src/data/searchHistory.js';

test('keeps the submitted query in the field state and records it for later searches', () => {
  assert.deepEqual(
    recordSearch({ query: 'earlier search', history: ['earlier search'] }, '  ambient study music  '),
    { query: 'ambient study music', history: ['ambient study music', 'earlier search'] },
  );
});

test('selects a history item as the next query without losing the list', () => {
  assert.deepEqual(
    selectSearch({ query: 'current', history: ['current', 'previous'] }, 'previous'),
    { query: 'previous', history: ['current', 'previous'] },
  );
});

test('clears only history and keeps the current query', () => {
  assert.deepEqual(
    clearSearchHistory({ query: 'keep this query', history: ['keep this query', 'older'] }),
    { query: 'keep this query', history: [] },
  );
});

test('moves repeated searches to the front without truncating the history', () => {
  assert.deepEqual(
    recordSearch(
      { query: 'old', history: ['old', 'second', 'third', 'fourth', 'fifth', 'sixth'] },
      'OLD',
    ),
    { query: 'OLD', history: ['OLD', 'second', 'third', 'fourth', 'fifth', 'sixth'] },
  );
});
