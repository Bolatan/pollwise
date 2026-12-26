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
  const client = { id: 'c1', company: 'company1', role: 'client', email: 'client@acme.com', verified: true };
  assert.equal(roleOf({ owner: 'a1', client: 'c1', companies: ['company1'], members: [] }, client), 'client');
  assert.equal(roleOf({ owner: 'a1', client: 'c2', companies: ['company2'], members: [] }, client), undefined);
  assert.equal(roleOf({ owner: 'a1', client: null, members: [] }, client), undefined);
  assert.equal(roleOf({ owner: 'a1', client: 'c1', companies: ['company1'], members: [] }, { id: 'g1', role: 'field-agent', verified: true }), undefined);
  assert.equal(roleOf({ owner: 'a1', client: 'c1', companies: ['company1'], members: [] }, { id: 'a2', role: 'admin', email: 'ops@example.com' }), 'owner');
});

import { permitted, transition, approvedFilter, interviewFlags, moneyKobo, nigerianStates, normalizeNigerianState, validResearchLocation } from '../lib/research-policy.js';
test('operational roles are isolated',()=>{
  assert.equal(permitted('finance-officer','qa'),false);
  assert.equal(permitted('qa-officer','qa'),true);
  assert.equal(permitted('client','analytics'),false);
  assert.equal(roleOf({owner:'staff'},{id:'staff',role:'finance-officer'}),undefined);
});
test('project lifecycle disallows skipping approvals',()=>{
  assert.equal(transition('draft','active'),false);
  assert.equal(transition('pilot','approved'),true);
  assert.equal(transition('review','delivered'),true);
});
test('QA filters retain legacy data and block pending responses',()=>{
  assert.deepEqual(approvedFilter,{$or:[{qaStatus:'approved'},{qaStatus:{$exists:false}}]});
  assert.equal(interviewFlags(5,['Yes']).length,1);
  assert.equal(interviewFlags(60,['Yes']).length,0);
});
test('finance amounts are nonnegative integer kobo',()=>{
  assert.equal(moneyKobo('250.50'),25050);
  assert.throws(()=>moneyKobo(-1));
  assert.throws(()=>moneyKobo('NaN'));
});

import { encryptMedia, decryptMedia } from '../lib/media-crypto.js';
test('MongoDB media encryption round trips and legacy media is readable',()=>{
  const previous=process.env.MEDIA_ENCRYPTION_KEY;
  try{
    process.env.MEDIA_ENCRYPTION_KEY=Buffer.alloc(32,7).toString('base64');
    const raw=Buffer.from('media test');
    const encrypted=encryptMedia(raw);
    assert.notDeepEqual(encrypted.data,raw);
    assert.deepEqual(decryptMedia(encrypted),raw);
    assert.deepEqual(decryptMedia({data:raw}),raw);
    assert.throws(()=>decryptMedia({...encrypted,tag:Buffer.alloc(16).toString('base64')}));
  }finally{if(previous===undefined)delete process.env.MEDIA_ENCRYPTION_KEY;else process.env.MEDIA_ENCRYPTION_KEY=previous;}
});


test('research territory supports all 36 Nigerian states and the FCT',()=>{
  assert.equal(nigerianStates.length,37);
  assert.equal(new Set(nigerianStates).size,37);
  for(const state of ["Abia","Adamawa","Akwa Ibom","Anambra","Bauchi","Bayelsa","Benue","Borno","Cross River","Delta","Ebonyi","Edo","Ekiti","Enugu","Gombe","Imo","Jigawa","Kaduna","Kano","Katsina","Kebbi","Kogi","Kwara","Lagos","Nasarawa","Niger","Ogun","Ondo","Osun","Oyo","Plateau","Rivers","Sokoto","Taraba","Yobe","Zamfara","FCT"]){
    assert.ok(nigerianStates.includes(state));
    assert.equal(validResearchLocation({state}),true);
    assert.equal(normalizeNigerianState(state.toUpperCase()),state);
  }
  assert.equal(normalizeNigerianState(' Abuja '),'FCT');
  assert.equal(normalizeNigerianState('Federal Capital Territory'),'FCT');
  assert.equal(normalizeNigerianState('Rivers State'),'Rivers');
  assert.equal(validResearchLocation({state:'Unknown'}),false);
  assert.equal(validResearchLocation({state:''}),false);
  assert.equal(validResearchLocation({state:'Lagos',lga:'Ikeja'}),true);
  assert.equal(validResearchLocation({state:'lagos',lga:'Obio/Akpor'}),false);
  assert.equal(validResearchLocation({state:'Rivers',lga:'Obio/Akpor'}),true);
  assert.equal(validResearchLocation({state:'FCT',lga:'AMAC'}),true);
  assert.equal(validResearchLocation({state:'Kano',lga:42}),false);
});
