import test from 'node:test';
import assert from 'node:assert/strict';
import { displayOptions } from '../lib/logic.js';
import { normalizeQuestionRules } from '../lib/field-rules.js';

test('shuffle keeps every option, stays stable and survives saving', () => {
  const q = { text: 'Pick', type: 'single', options: ['a', 'b', 'c', 'd'], shuffle: true };
  const first = displayOptions(q);
  assert.deepEqual([...first].sort(), q.options);
  assert.equal(displayOptions({ ...q }), first);
  assert.deepEqual(q.options, ['a', 'b', 'c', 'd']);
  assert.equal(normalizeQuestionRules([q])[0].shuffle, true);
});
