import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {incomingAllowed,incomingAgent,incomingToken,incomingXml,checkVoiceProvider} from '../lib/browser-voice.js';
import {parseBoundaryLayer,boundaryJoin,boundaryExtent} from '../lib/spatial-analysis.js';
import {comparisonMetric,normalizeComparison} from '../lib/analytics-workbook.js';
import {offlinePlan,checkOfflineCapacity,mergeOfflinePackages,syncIssue} from '../lib/offline-pack.js';
import {signOfflineAuditSlot,verifyOfflineAuditSlot} from '../lib/offline-audit.js';
const id='a'.repeat(24),id2='b'.repeat(24),phone='+2348012345678',env={TWILIO_ACCOUNT_SID:'AC'+'a'.repeat(32),TWILIO_AUTH_TOKEN:'test-secret',TWILIO_FROM_NUMBER:phone,TWILIO_API_KEY_SID:'SK'+'b'.repeat(32),TWILIO_API_KEY_SECRET:'voice-secret',TWILIO_TWIML_APP_SID:'AP'+'c'.repeat(32),TWILIO_WEBRTC_WEBHOOK_URL:'https://example.org/api/telephone/webrtc/twiml',TWILIO_INBOUND_WEBHOOK_URL:'https://example.org/api/telephone/webrtc/inbound',TWILIO_INBOUND_ROUTES:JSON.stringify({[phone]:id})};
test('inbound tokens are receiver-only and the webhook maps only configured numbers',()=>{
 assert(incomingAllowed(env,id));assert(!incomingAllowed(env,id2));assert.throws(()=>incomingToken(env,id2));
 const payload=JSON.parse(Buffer.from(incomingToken(env,id,1000000).split('.')[1],'base64url'));assert.equal(payload.grants.identity,'receiver_'+id);assert.equal(payload.grants.voice.incoming.allow,true);assert.equal(payload.grants.voice.outgoing,undefined);
 const b={AccountSid:env.TWILIO_ACCOUNT_SID,CallSid:'CA'+'d'.repeat(32),Direction:'inbound',To:phone,From:'+2348098765432'};
 const sig=body=>crypto.createHmac('sha1',env.TWILIO_AUTH_TOKEN).update(env.TWILIO_INBOUND_WEBHOOK_URL+Object.keys(body).sort().map(k=>k+body[k]).join('')).digest('base64');
 assert.equal(incomingAgent(env,b,sig(b)),id);assert.equal(incomingAgent(env,{...b,To:'+2348000000000'},sig(b)),null);
 const other={...b,Direction:'outbound-api'};assert.equal(incomingAgent(env,other,sig(other)),null);assert.match(incomingXml(env,id),/record="do-not-record".*<Client>receiver_a/);
});
test('provider diagnostics GET only, reports webhook matching, never dials',async()=>{
 const calls=[],fetcher=async(url,options)=>{calls.push({url,options});return {ok:true,json:async()=>url.includes('/Applications/')?{voice_url:env.TWILIO_WEBRTC_WEBHOOK_URL,voice_method:'POST'}:url.includes('IncomingPhoneNumbers')?{incoming_phone_numbers:[{phone_number:phone,voice_url:env.TWILIO_INBOUND_WEBHOOK_URL,voice_method:'POST'}]}:{status:'active'}};};
 assert.deepEqual(await checkVoiceProvider(env,fetcher),{accountActive:true,outboundWebhook:true,inbound:[{configured:true}]});assert.equal(calls.length,3);assert(calls.every(c=>!c.options.method&&!c.url.includes('/Calls')));
});
const square=(name,x,y)=>({type:'Feature',properties:{name},geometry:{type:'Polygon',coordinates:[[[x,y],[x+1,y],[x+1,y+1],[x,y+1],[x,y]]]}});
test('boundary joins count overlaps, exclude nonconsented or rejected points',()=>{
 const layer=parseBoundaryLayer({type:'FeatureCollection',features:[square('West',3,6),square('East',3.5,6)]});
 const row=(lon,lat,extra={})=>({consent:true,gpsConsent:true,qaStatus:'approved',gps:{lon,lat,accuracy:10},...extra});
 const r=boundaryJoin([row(3.2,6.2),row(3.7,6.2),row(5,6),row(3.1,6.1,{consent:false}),row(3.1,6.1,{qaStatus:'rejected'})],layer);
 assert.deepEqual(r,{eligible:3,unmatched:1,overlap:1,areas:[{name:'West',count:2},{name:'East',count:1}]});assert(boundaryExtent(layer)[0]<3);assert.throws(()=>parseBoundaryLayer({type:'FeatureCollection',features:[square('x',3,6),square('x',4,6)]}));
});
test('workbook statistics exclude mismatched versions and hidden values, report IQR',()=>{
 const s={questionnaireVersion:2,questions:[{type:'number'}]},rows=Array.from({length:10},(_,i)=>({consent:true,qaStatus:'approved',questionnaireVersion:2,values:[i===9?'100':String(i)]}));
 const r=comparisonMetric(s,0,[...rows,{consent:false,values:[500]},{consent:true,questionnaireVersion:1,values:[500]}]);assert.equal(r.answered,10);assert.equal(r.excluded,2);assert.equal(r.outliers,1);assert.equal(r.median,4.5);
 const c=comparisonMetric({questions:[{type:'multi',options:['A','B']}]},0,[{consent:true,values:[['A','B']]},{consent:true,values:[['B']]}]);assert.deepEqual(c.counts,[{label:'A',count:1,percent:50},{label:'B',count:2,percent:100}]);assert.throws(()=>normalizeComparison({selections:[{survey:id,question:-1,version:1}]}));
});
test('offline batch planning and conflict classification preserve queued responses',()=>{
 const req=offlinePlan([{_id:id}],[{_id:id2,status:'open',surveys:[id],dueAt:'2027-01-01'}],'all');assert.deepEqual(req,[{id,survey:id},{id:id+':'+id2,survey:id,caseId:id2,dueAt:'2027-01-01'}]);assert.equal(mergeOfflinePackages(req,[req[0]]).length,2);assert.throws(()=>checkOfflineCapacity(Array.from({length:50},(_,i)=>({id:String(i)})),req));assert.equal(syncIssue({status:409}).retryable,false);assert.equal(syncIssue({status:503}).retryable,true);
});
test('offline recording slot is authenticated, expires, and is bound to survey/agent/version',()=>{
 const ctx={survey:id,agent:id2,version:3,selected:true,now:1000};const proof=signOfflineAuditSlot('secret',ctx);assert.equal(verifyOfflineAuditSlot('secret',proof,ctx).selected,true);assert.equal(verifyOfflineAuditSlot('secret',proof,{...ctx,version:4}),null);assert.equal(verifyOfflineAuditSlot('wrong',proof,ctx),null);assert.equal(verifyOfflineAuditSlot('secret',proof,{...ctx,now:1000+31*864e5}),null);
});
test('cluster coarsening conserves total counts without source coordinates',async()=>{
 const {aggregateDensity}=await import('../lib/spatial-analysis.js');
 const bins=aggregateDensity([{lon:3.125,lat:6.125,count:3},{lon:3.375,lat:6.375,count:4}],1);
 assert.deepEqual(bins,[{lon:3.5,lat:6.5,count:7}]);
});
