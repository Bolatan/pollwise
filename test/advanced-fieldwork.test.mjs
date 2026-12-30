import test from 'node:test';
import assert from 'node:assert/strict';
import {compileStructuredForm,checkStructured} from '../lib/structured-form.js';
import {saveStructuredMedia,structuredAttachments,sensitiveValue,pluginSupports} from '../lib/structured-fields.js';
import {checkAnswers,publicBlock} from '../lib/public-survey.js';
import {integrationDataset} from '../lib/integration-data.js';
import {correction} from '../lib/quality.js';
import {offlinePrefillValues,validPrefillSnapshot,OFFLINE_PREFILL_TTL} from '../lib/followup.js';
import {parseSpatialQuery,spatialSummary,distanceKm} from '../lib/spatial-analysis.js';
import {twilioRequest,startCall,agentNumber,pushZapier,refreshPowerBi} from '../lib/provider-native.js';
const source={survey:[{type:'begin_repeat',name:'houses'},{type:'begin_repeat',name:'people'},{type:'image',name:'photo',required:'yes'},{type:'geopoint',name:'gps'},{type:'calculate',name:'visit',calculation:'position(..)'},{type:'end_repeat'},{type:'end_repeat'}]};
const question={type:'xlsform',text:'Nested',xls:source};
const image='data:image/jpeg;base64,YWJj';
const raw={houses:[{people:[{photo:{consent:true,data:image},gps:{consent:true,data:[6,3,0,10]}},{photo:{consent:true,data:image}}]}]};
test('nested media requires consent, is blocked in public surveys, and persists attachment references',async()=>{
 assert.ok(publicBlock({questions:[question]}));assert.ok(checkAnswers([question],[raw]).error);
 const checked=checkAnswers([question],[raw],{allowMedia:true});assert.ok(!checked.error,checked.error);
 assert.equal(checked.values[0].houses[0].people[1].visit,2);
 const bad=structuredClone(raw);bad.houses[0].people[0].photo.consent=false;assert.ok(checkStructured(source,bad,{allowSensitive:true}).error);
 const ids=['a'.repeat(24),'b'.repeat(24)],{nodes}=compileStructuredForm(source);let i=0;
 const saved=await saveStructuredMedia(nodes,checked.values[0],async data=>{assert.equal(data,image);return ids[i++];});
 assert.equal(i,2);assert.ok(!JSON.stringify(saved).includes('base64'));assert.deepEqual(structuredAttachments(nodes,saved).map(x=>x.file),ids);
 assert.ok(!checkStructured(source,saved,{allowSensitive:true,stored:true}).error);
 assert.ok(checkStructured(source,saved,{allowSensitive:true}).error);
 assert.equal(integrationDataset({questions:[question]},[], 'wide').columns.length,3);
 assert.match(correction([question],[saved],[raw]).error,/Attachment/);
});
test('sensors and plugin values validate bounded geometry, consent and field type',()=>{
 assert.equal(sensitiveValue('battery',{consent:true,data:0},{allowSensitive:true}).data,0);
 assert.equal(sensitiveValue('orientation',{consent:true,data:[361,0,0]},{allowSensitive:true}),null);
 assert.equal(sensitiveValue('geoshape',{consent:true,data:[[1,2,0,5]]},{allowSensitive:true}),null);
 assert.ok(pluginSupports('fs:slider','range'));assert.ok(!pluginSupports('fs:slider','text'));
 const f={survey:[{type:'range',name:'score',appearance:'fs:slider',parameters:'start=0 end=10 step=2'}]};
 assert.equal(checkStructured(f,{score:'4'}).value.score,'4');assert.ok(checkStructured(f,{score:'5'}).error);
});
test('offline prefill is explicit, mapped, version-bound and expires',()=>{
 const source={_id:'a',project:'p',companies:['c'],questions:[{type:'number'}]},target={_id:'b',project:'p',companies:['c'],questions:[{type:'number'}]},cfg={sourceVersion:1,targetVersion:1,mappings:[{from:0,to:0}]},response={consent:true,qaStatus:'approved',values:['12']};
 assert.deepEqual(offlinePrefillValues(source,target,response,cfg),[]);
 const values=offlinePrefillValues(source,target,{...response,offlineReuseConsent:true},cfg);assert.deepEqual(values,[{index:0,value:'12'}]);
 const now=1000,pkg={downloadedAt:now,form:{case:{_id:'case'},questionnaireVersion:1}},snapshot={caseId:'case',version:1,expiresAt:now+OFFLINE_PREFILL_TTL,values};
 assert.ok(validPrefillSnapshot(snapshot,pkg,now));assert.ok(!validPrefillSnapshot(snapshot,pkg,now+OFFLINE_PREFILL_TTL));assert.ok(!validPrefillSnapshot({...snapshot,caseId:'other'},pkg,now));
});
test('spatial queries filter consent, QA, polygon holes and distance',()=>{
 const rows=[{consent:true,gpsConsent:true,gps:{lat:6,lon:3,accuracy:10}},{consent:true,gpsConsent:true,gps:{lat:7,lon:4,accuracy:20}},{consent:false,gpsConsent:true,gps:{lat:6,lon:3,accuracy:5}}];
 const q=parseSpatialQuery({mode:'radius',center:[3,6],radius:20,resolution:.25});const result=spatialSummary(rows,q);assert.equal(result.eligible,2);assert.equal(result.matched,1);assert.equal(result.cells.length,1);assert.ok(distanceKm([3,6],[4,7])>100);
 const g={type:'Polygon',coordinates:[[[2,5],[5,5],[5,8],[2,8],[2,5]],[[2.9,5.9],[3.1,5.9],[3.1,6.1],[2.9,6.1],[2.9,5.9]]]};
 assert.equal(spatialSummary(rows,parseSpatialQuery({mode:'polygon',geometry:g})).matched,1);
 assert.throws(()=>parseSpatialQuery({mode:'polygon',geometry:{type:'Polygon',coordinates:[[[0,0],[1,0],[1,1],[0,1]]]}}));
});
test('Twilio bridge uses only configured numbers, no recording, explicit provider acknowledgement',async()=>{
 const env={TWILIO_ACCOUNT_SID:'AC'+'a'.repeat(32),TWILIO_AUTH_TOKEN:'fake',TWILIO_FROM_NUMBER:'+2348012345678',TWILIO_AGENT_NUMBERS:'{"a@example.com":"+2348091111111"}'};
 const agent=agentNumber('a@example.com',env),recipient='+2348092222222',r=twilioRequest(env,agent,recipient);assert.equal(r.body.get('To'),agent);assert.match(r.body.get('Twiml'),/Dial/);assert.ok(!r.body.has('Record'));assert.throws(()=>twilioRequest(env,agent,'https://example.com'));
 const d=await startCall(env,agent,recipient,async()=>({ok:true,json:async()=>({sid:'CA'+'b'.repeat(32),status:'queued'})}));assert.equal(d.status,'queued');
});
test('native providers restrict destinations and report acceptance, not completion',async()=>{
 let called=0;const mock=async()=>{called++;return {ok:true,json:async()=>({access_token:'fake'})};};
 await assert.rejects(pushZapier({ZAPIER_WEBHOOK_URL:'https://evil.example/hooks/catch/1/a/'},{rows:[]},mock));assert.equal(called,0);
 assert.deepEqual(await pushZapier({ZAPIER_WEBHOOK_URL:'https://hooks.zapier.com/hooks/catch/1/abc/'},{rows:[[1]]},mock),{accepted:true,rows:1});
 const id='a'.repeat(8)+'-aaaa-aaaa-aaaa-'+'a'.repeat(12);
 assert.deepEqual(await refreshPowerBi({POWERBI_TENANT_ID:id,POWERBI_CLIENT_ID:id,POWERBI_WORKSPACE_ID:id,POWERBI_DATASET_ID:id,POWERBI_CLIENT_SECRET:'fake'},mock),{accepted:true});
});
test('Google service-account publication creates a new tab and writes RAW cells',async()=>{
 const {generateKeyPairSync}=await import('node:crypto'),{publishSheet}=await import('../lib/provider-native.js');
 const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048,privateKeyEncoding:{type:'pkcs8',format:'pem'},publicKeyEncoding:{type:'spki',format:'pem'}});
 const env={GOOGLE_SHEETS_CLIENT_EMAIL:'svc@example.com',GOOGLE_SHEETS_PRIVATE_KEY:privateKey,GOOGLE_SHEETS_SPREADSHEET_ID:'a'.repeat(30)},calls=[];
 const result=await publishSheet(env,{columns:[{name:'q1'}],rows:[['=SUM(A1:A2)']]},async(url,options)=>{calls.push({url,options});return {ok:true,json:async()=>calls.length===1?{access_token:'fake'}:calls.length===2?{replies:[{addSheet:{properties:{sheetId:12}}}]}:{}};});
 assert.equal(result.rows,1);assert.match(result.url,/#gid=12$/);assert.match(calls[2].url,/valueInputOption=RAW/);assert.deepEqual(JSON.parse(calls[2].options.body).values,[['q1'],['=SUM(A1:A2)']]);
});
