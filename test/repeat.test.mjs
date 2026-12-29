import test from 'node:test';
import assert from 'node:assert/strict';
import { checkAnswers } from '../lib/public-survey.js';

test('repeat entries are cleaned and required', () => {
  const q = [{ text: 'Household', type: 'repeat', options: ['Name', 'Age'], required: true }];
  assert.deepEqual(checkAnswers(q, [['Name: Ada Obi; Age: 5', 'Name: ; Age: ']]).values[0], ['Name: Ada Obi; Age: 5']);
  assert.match(checkAnswers(q, [[]]).error, /Please answer/);
});
