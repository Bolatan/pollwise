import test from 'node:test';
import assert from 'node:assert';
import { visible } from '../lib/logic.js';
import { match } from '../lib/totp.js';
import { SUPER_ADMIN_EMAIL, isAdmin, isSuperAdmin, canInterview, roleOf } from '../lib/roles.js';

test('AT-07: skip logic jumps to question 4', () => {
  const qs = [{ skipIf: 'No', skipTo: 4 }, {}, {}, {}];
  assert.deepEqual(visible(qs, ['No']), [true, false, false, true]);
  assert.deepEqual(visible(qs, ['Yes']), [true, true, true, true]);
});
test('authenticator code matches the RFC 6238 example', () => {
  assert.equal(match('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', '287082', 59000), 1);
});
test('the super admin role is reserved for bolatan@gmail.com', () => {
  assert.equal(SUPER_ADMIN_EMAIL, 'bolatan@gmail.com');
  assert.equal(isSuperAdmin({ email: SUPER_ADMIN_EMAIL, role: 'super-admin' }), true);
  assert.equal(isSuperAdmin({ email: 'someone@example.com', role: 'super-admin' }), false);
  assert.equal(isAdmin({ email: 'someone@example.com', role: 'super-admin' }), false);
  assert.equal(isAdmin({ email: 'ops@example.com', role: 'admin' }), true);
});
test('only field agents and admins can conduct interviews', () => {
  assert.equal(canInterview({ role: 'field-agent' }), true);
  assert.equal(canInterview({ role: 'admin' }), true);
  assert.equal(canInterview({ email: SUPER_ADMIN_EMAIL, role: 'super-admin' }), true);
  assert.equal(canInterview({ role: 'client' }), false);
  assert.equal(canInterview({ role: null }), false);
});
test('corporate clients only reach surveys conducted on their behalf', () => {
  const client = { id: 'c1', role: 'client', email: 'client@acme.com', verified: true };
  assert.equal(roleOf({ owner: 'a1', client: 'c1', members: [] }, client), 'client');
  assert.equal(roleOf({ owner: 'a1', client: 'c2', members: [] }, client), undefined);
  assert.equal(roleOf({ owner: 'a1', client: null, members: [] }, client), undefined);
  assert.equal(roleOf({ owner: 'a1', client: 'c1', members: [] }, { id: 'g1', role: 'field-agent', verified: true }), undefined);
  assert.equal(roleOf({ owner: 'a1', client: 'c1', members: [] }, { id: 'a2', role: 'admin', email: 'ops@example.com' }), 'owner');
});
