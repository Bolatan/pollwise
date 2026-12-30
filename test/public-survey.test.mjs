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

import { publicLookup, publicPath, publicAvailability, reservationFilter, validSubmissionId, publicPayload, consentVersion, consentText } from '../lib/public-survey.js';
const id='a'.repeat(24), token='b'.repeat(48);
const survey={_id:id,publicLink:true,publicLinkToken:token,questions:q,questionnaireVersion:3,publicConsentVersion:2,publicConsentText:'I agree to this study',count:1,limit:2,qaRequired:true,project:'Study'};
test('new public tokens are separate from survey IDs; legacy links cannot resolve tokenised surveys',()=>{
 assert.deepEqual(publicLookup(token),{publicLinkToken:token,publicLink:true});
 assert.deepEqual(publicLookup(id),{_id:id,publicLink:true,publicLinkToken:null});
 assert.equal(publicLookup('not-a-token'),null);
 assert.equal(publicPath(survey),'/p/'+token);
 assert.equal(publicPath({...survey,publicLinkToken:undefined}),'/p/'+id);
 assert.equal(publicPath({...survey,publicLink:false}),null);
});
test('public availability enforces enablement, dates, suspension, archive, supported types and cap',()=>{
 const now=new Date('2026-12-30T09:00:00Z');
 assert.equal(publicAvailability(survey,now),true);
 for(const changes of [{publicLink:false},{suspended:true},{archived:true},{identified:true},{questions:[{type:'file'}]},{count:2},{opensAt:new Date(now.getTime()+1)},{closesAt:now}])assert.equal(publicAvailability({...survey,...changes},now),false);
});
test('atomic slot filter pins public token, version, consent, QA, current schedule and response cap',()=>{
 const now=new Date('2026-12-30T09:00:00Z'),f=reservationFilter(survey,now);
 assert.equal(f.publicLinkToken,token);assert.equal(f.publicLink,true);assert.deepEqual(f.archived,{$ne:true});assert.equal(f.qaRequired,true);
 assert.ok(f.$and.some(x=>x.questionnaireVersion===3));assert.ok(f.$and.some(x=>x.publicConsentVersion===2));
 assert.ok(f.$and.some(x=>x.$or?.some(y=>y.closesAt?.$gt===now)));
 assert.ok(f.$and.some(x=>x.$or?.some(y=>y.$expr)));
 assert.equal(reservationFilter({...survey,publicLinkToken:null}).publicLinkToken,null);
});
test('public questionnaire exposes only respondent fields and versioned consent, never management metadata',()=>{
 const payload=publicPayload({...survey,owner:'secret',agents:['secret'],shareToken:'secret',webhook:'secret',questions:[{...q[0],_id:'secret',minSeconds:9,internal:'secret'}]});
 assert.equal(payload.version,3);assert.equal(payload.consentVersion,2);assert.equal(payload.consentText,'I agree to this study');
 assert.equal(payload.owner,undefined);assert.equal(payload.publicLinkToken,undefined);assert.equal(payload.webhook,undefined);assert.equal(payload.questions[0]._id,undefined);assert.equal(payload.questions[0].minSeconds,undefined);
 assert.equal(consentVersion({}),1);assert.ok(consentText({}));
 assert.equal(validSubmissionId('b3592998-2600-4e00-a000-000000000000'),true);assert.equal(validSubmissionId('bad'),false);
});
test('public optional and hidden answers cannot bypass required validation or inject extra answers',()=>{
 const questions=[{...q[0],required:true},{text:'Followup',type:'text',required:true,relevanceSource:0,relevanceOp:'eq',relevanceValue:'b'}];
 assert.deepEqual(checkAnswers(questions,['a','hidden data']).values,['a','']);
 assert.ok(checkAnswers(questions,['b','']).error);
 assert.ok(checkAnswers([{text:'Number',type:'number'}],[{}]).error);
 assert.ok(checkAnswers(q,['a','extra']).error);
 assert.ok(checkAnswers([{text:'Text',type:'text'}],['x'.repeat(2001)]).error);
});
