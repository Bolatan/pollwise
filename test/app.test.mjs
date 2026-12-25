import test from 'node:test';
import assert from 'node:assert';
import { visible } from '../lib/logic.js';
import { match } from '../lib/totp.js';

test('AT-07: skip logic jumps to question 4', () => {
  const qs = [{ skipIf: 'No', skipTo: 4 }, {}, {}, {}];
  assert.deepEqual(visible(qs, ['No']), [true, false, false, true]);
  assert.deepEqual(visible(qs, ['Yes']), [true, true, true, true]);
});
test('authenticator code matches the RFC 6238 example', () => {
  assert.equal(match('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', '287082', 59000), 1);
});
