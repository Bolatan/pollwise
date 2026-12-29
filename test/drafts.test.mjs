import test from 'node:test';
import assert from 'node:assert/strict';
import { saveDraft, readDraft } from '../lib/drafts.js';

test('drafts drop media and are discarded when the form changes', () => {
  const store = new Map();
  globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) };
  saveDraft('k', { version: 1, values: ['a', 'data:image/jpeg;base64,xx'] });
  assert.deepEqual(readDraft('k', 1).values, ['a', null]);
  assert.equal(readDraft('k', 2), null);
  assert.equal(store.size, 0);
});
