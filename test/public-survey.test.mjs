import test from 'node:test';
import assert from 'node:assert/strict';
import { checkAnswers, publicBlock } from '../lib/public-survey.js';

const q = [{ text: 'Pick', type: 'single', options: ['a', 'b'], required: true }];
test('public answers are validated', () => {
  assert.deepEqual(checkAnswers(q, ['a']).values, ['a']);
  assert.match(checkAnswers(q, ['z']).error, /Please answer/);
  assert.ok(publicBlock({ questions: [{ type: 'photo' }] }));
  assert.equal(publicBlock({ questions: q }), '');
});
