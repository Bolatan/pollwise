import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {compileStandardXPath,evaluateStandardXPath,xpathDocument,xpathElement} from '../lib/standard-xpath.js';
import {compileStructuredForm,resolveStructured,checkStructured,importStructuredForm} from '../lib/structured-form.js';
import {normalizePlugins,pluginResult} from '../lib/field-plugins.js';
import {voiceToken,voiceIdentity,webRtcConfigured,validVoiceWebhook,grantHash,newGrant,browserDialXml,HANGUP} from '../lib/browser-voice.js';
const settings=[{xpath_engine:'3.1',form_id:'household'}];
test('standards XPath uses actual nested XML paths, predicates, axes, and standard functions',()=>{
 const source={settings,survey:[{type:'begin_repeat',name:'members'},{type:'integer',name:'age',constraint:'. >= 0'},{type:'end_repeat'},{type:'calculate',name:'adult_count',calculation:'count(/household/members[age >= 18])'},{type:'calculate',name:'ages',calculation:'sum(/household//age)'},{type:'calculate',name:'summary',calculation:'upper-case("adult")'}]};
 const {nodes}=compileStructuredForm(source),result=resolveStructured(nodes,{members:[{age:20},{age:12}]},{validate:true});
 assert.deepEqual(result.errors,[]);assert.equal(result.values.adult_count,1);assert.equal(result.values.ages,32);assert.equal(result.values.summary,'ADULT');
 assert.match(checkStructured(source,{members:[{age:-1}]}).error,/constraint/);
});
test('standard expressions use local repeat values and only canonical preceding nodes',()=>{
 const {nodes}=compileStructuredForm({settings,survey:[{type:'begin_repeat',name:'members'},{type:'integer',name:'age'},{type:'text',name:'private_note',relevant:'false()'},{type:'calculate',name:'adult',calculation:'if(${age} >= 18) then "yes" else "no"'},{type:'end_repeat'},{type:'calculate',name:'hidden_count',calculation:'count(//private_note)'}]});
 const r=resolveStructured(nodes,{members:[{age:30,private_note:'ignored'},{age:10}]});
 assert.equal(r.values.members[0].adult,'yes');assert.equal(r.values.members[1].adult,'no');assert.equal(r.values.hidden_count,0);
});
test('XPath rejects external access, unbounded generators, dynamic invocation and dangerous regex',()=>{
 for(const x of ['doc("https://example.org")','(1 to 999999999)','function($x){$x}(1)','matches("aaaa","(a+)+$")','${unknown}','current-dateTime()'])assert.throws(()=>compileStandardXPath(x));
 const root=xpathDocument();xpathElement(root,'code','2345678');
 assert.equal(evaluateStandardXPath(compileStandardXPath('matches(/data/code,"^[0-9]{7}$")',new Set(),{boolean:true}),{},root),true);
});
test('plugin manifest is versioned and preserved by structured import, text only',()=>{
 const plugins=[{id:'plugin:capitalise',version:'1.0.0',code:'s => s.toUpperCase()'}];
 const [q]=importStructuredForm([{type:'text',name:'code',appearance:'plugin:capitalise'}],[],[],[],plugins);
 assert.deepEqual(q.xls.plugins,plugins);assert.equal(compileStructuredForm(q.xls).nodes[0].plugin.code,plugins[0].code);
 assert.throws(()=>compileStructuredForm({survey:[{type:'integer',name:'age',appearance:'plugin:capitalise'}],plugins}));
 assert.throws(()=>normalizePlugins([...plugins,...plugins]));assert.throws(()=>pluginResult({value:'x'}));assert.equal(pluginResult('ABC'),'ABC');
 assert.equal(checkStructured(q.xls,{code:'typed manually'}).value.code,'typed manually');
});
const env={TWILIO_ACCOUNT_SID:'AC'+'a'.repeat(32),TWILIO_AUTH_TOKEN:'test-secret',TWILIO_FROM_NUMBER:'+2348012345678',TWILIO_API_KEY_SID:'SK'+'b'.repeat(32),TWILIO_API_KEY_SECRET:'voice-secret',TWILIO_TWIML_APP_SID:'AP'+'c'.repeat(32),TWILIO_WEBRTC_WEBHOOK_URL:'https://example.org/api/telephone/webrtc/twiml'};
test('browser voice JWT is short-lived, outbound only and scoped to TwiML app',()=>{
 assert(webRtcConfigured(env));const identity=voiceIdentity('a'.repeat(24)),token=voiceToken(env,identity,1000000),[header,payload,sig]=token.split('.');
 const p=JSON.parse(Buffer.from(payload,'base64url'));assert.equal(p.exp-p.iat,300);assert.equal(p.grants.identity,identity);assert.equal(p.grants.voice.incoming.allow,false);assert.equal(p.grants.voice.outgoing.application_sid,env.TWILIO_TWIML_APP_SID);
 assert.equal(sig,crypto.createHmac('sha256',env.TWILIO_API_KEY_SECRET).update(header+'.'+payload).digest('base64url'));assert.throws(()=>voiceToken(env,'other'));
 assert.notEqual(grantHash(newGrant()),grantHash(newGrant()));
});
test('browser voice webhook signature rejects tampering, wrong account and duplicate values',()=>{
 const body={AccountSid:env.TWILIO_ACCOUNT_SID,CallSid:'CA'+'d'.repeat(32),From:'client:'+voiceIdentity('a'.repeat(24)),grant:newGrant()};
 const sign=b=>crypto.createHmac('sha1',env.TWILIO_AUTH_TOKEN).update(env.TWILIO_WEBRTC_WEBHOOK_URL+Object.keys(b).sort().map(k=>k+b[k]).join('')).digest('base64');
 assert(validVoiceWebhook(env,body,sign(body)));assert(!validVoiceWebhook(env,{...body,grant:'changed'},sign(body)));assert(!validVoiceWebhook(env,{...body,grant:['a','b']},sign(body)));
 const other={...body,AccountSid:'AC'+'e'.repeat(32)};assert(!validVoiceWebhook(env,other,sign(other)));
 assert.match(browserDialXml(env,'+2348098765432'),/record="do-not-record"/);assert.equal(browserDialXml(env,'<Number>'),HANGUP);
});
test('external instance predicates and relative paths work without network access',()=>{
 const s={settings,external:[{dataset:'regions',code:'LA',label:'Lagos'},{dataset:'regions',code:'OS',label:'Osun'}],survey:[{type:'text',name:'code'},{type:'calculate',name:'region',calculation:"string(instance('regions')/root/item[code = ${code}]/label)"},{type:'text',name:'detail',relevant:"../code = 'LA'",constraint:"regex(., '^[0-9]{2}$')"}]};
 const {nodes}=compileStructuredForm(s);const r=resolveStructured(nodes,{code:'LA',detail:'12'},{validate:true});assert.deepEqual(r.errors,[]);assert.equal(r.values.region,'Lagos');assert.equal(r.values.detail,'12');assert.match(checkStructured(s,{code:'LA',detail:'AB'}).error,/constraint/);assert.equal(resolveStructured(nodes,{code:'OS',detail:'12'}).values.detail,undefined);
});
