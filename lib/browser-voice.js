import crypto from 'node:crypto';
import {twilioConfigured} from './provider-native.js';
const sid=(prefix,s)=>typeof s==='string'&&new RegExp('^'+prefix+'[a-f0-9]{32}$','i').test(s);
const e164=s=>typeof s==='string'&&/^\+[1-9]\d{7,14}$/.test(s);
export function webRtcUrl(env){
 try{const u=new URL(env.TWILIO_WEBRTC_WEBHOOK_URL);return u.protocol==='https:'&&!u.username&&!u.password&&!u.search&&!u.hash&&u.pathname==='/api/telephone/webrtc/twiml'?u.href:null;}catch{return null;}
}
export const webRtcConfigured=env=>twilioConfigured(env)&&sid('SK',env.TWILIO_API_KEY_SID)&&Boolean(env.TWILIO_API_KEY_SECRET)&&sid('AP',env.TWILIO_TWIML_APP_SID)&&Boolean(webRtcUrl(env));
export const voiceIdentity=id=>'agent_'+String(id);
const encode=v=>Buffer.from(JSON.stringify(v)).toString('base64url');
export function voiceToken(env,identity,now=Date.now()){
 if(!webRtcConfigured(env)||!/^agent_[a-f0-9]{24}$/.test(identity))throw Error('Browser calling is not configured');
 const iat=Math.floor(now/1000),body=encode({typ:'JWT',alg:'HS256',cty:'twilio-fpa;v=1'})+'.'+encode({jti:env.TWILIO_API_KEY_SID+'-'+crypto.randomBytes(12).toString('hex'),iss:env.TWILIO_API_KEY_SID,sub:env.TWILIO_ACCOUNT_SID,iat,nbf:iat-5,exp:iat+300,grants:{identity,voice:{outgoing:{application_sid:env.TWILIO_TWIML_APP_SID},incoming:{allow:false}}}});
 return body+'.'+crypto.createHmac('sha256',env.TWILIO_API_KEY_SECRET).update(body).digest('base64url');
}
export const grantHash=grant=>crypto.createHash('sha256').update(grant).digest('hex');
export const newGrant=()=>crypto.randomBytes(32).toString('hex');
// Twilio's signature for a form-encoded webhook: exact public URL plus sorted
// parameter names and values. Reject malformed/duplicate parameters.
export function validVoiceWebhook(env,body,signature){
 const url=webRtcUrl(env);if(!webRtcConfigured(env)||!url||!body||typeof signature!=='string'||Object.values(body).some(v=>typeof v!=='string'))return false;
 const data=url+Object.keys(body).sort().map(k=>k+body[k]).join('');
 const expected=crypto.createHmac('sha1',env.TWILIO_AUTH_TOKEN).update(data).digest('base64');
 const a=Buffer.from(signature),b=Buffer.from(expected);return a.length===b.length&&crypto.timingSafeEqual(a,b)&&body.AccountSid===env.TWILIO_ACCOUNT_SID;
}
export const HANGUP='<?xml version="1.0" encoding="UTF-8"?><Response><Hangup/></Response>';
export function browserDialXml(env,phone){if(!webRtcConfigured(env)||!e164(phone))return HANGUP;return '<?xml version="1.0" encoding="UTF-8"?><Response><Dial callerId="'+env.TWILIO_FROM_NUMBER+'" timeout="25" timeLimit="1800" record="do-not-record"><Number>'+phone+'</Number></Dial></Response>';}
// Separate receiver identities prevent a listening browser from acquiring outbound grants.
export function inboundRoutes(env){
 try{const data=JSON.parse(env.TWILIO_INBOUND_ROUTES||'{}');if(!data||Array.isArray(data)||typeof data!=='object'||Object.keys(data).length>10)return {};
  const routes=Object.entries(data);if(routes.some(([phone,agent])=>!e164(phone)||typeof agent!=='string'||! /^[a-f0-9]{24}$/.test(agent)))return {};
  return Object.fromEntries(routes);
 }catch{return {};}
}
export function inboundUrl(env){
 try{const u=new URL(env.TWILIO_INBOUND_WEBHOOK_URL);return u.protocol==='https:'&&!u.username&&!u.password&&!u.search&&!u.hash&&u.pathname==='/api/telephone/webrtc/inbound'?u.href:null;}catch{return null;}
}
export const incomingConfigured=env=>webRtcConfigured(env)&&Boolean(inboundUrl(env))&&Object.keys(inboundRoutes(env)).length>0;
export const incomingAllowed=(env,agent)=>incomingConfigured(env)&&Object.values(inboundRoutes(env)).includes(String(agent));
export const incomingIdentity=agent=>'receiver_'+String(agent);
export function incomingToken(env,agent,now=Date.now()){
 if(!incomingAllowed(env,agent))throw Error('Incoming browser calling is not configured for this agent');
 const iat=Math.floor(now/1000),body=encode({typ:'JWT',alg:'HS256',cty:'twilio-fpa;v=1'})+'.'+encode({jti:env.TWILIO_API_KEY_SID+'-'+crypto.randomBytes(12).toString('hex'),iss:env.TWILIO_API_KEY_SID,sub:env.TWILIO_ACCOUNT_SID,iat,nbf:iat-5,exp:iat+300,grants:{identity:incomingIdentity(agent),voice:{incoming:{allow:true}}}});
 return body+'.'+crypto.createHmac('sha256',env.TWILIO_API_KEY_SECRET).update(body).digest('base64url');
}
export function incomingAgent(env,body,signature){
 if(!incomingConfigured(env)||!validSignedRequest(env,inboundUrl(env),body,signature)||body.Direction!=='inbound'||!sid('CA',body.CallSid))return null;
 const routes=inboundRoutes(env);return Object.hasOwn(routes,body.To)?routes[body.To]:null;
}
export function incomingXml(env,agent){
 if(!incomingAllowed(env,agent))return HANGUP;
 return '<?xml version="1.0" encoding="UTF-8"?><Response><Dial timeout="25" timeLimit="1800" record="do-not-record"><Client>'+incomingIdentity(agent)+'</Client></Dial><Hangup/></Response>';
}
function validSignedRequest(env,url,body,signature){
 if(!url||!body||typeof signature!=='string'||Object.values(body).some(v=>typeof v!=='string'))return false;
 const expected=crypto.createHmac('sha1',env.TWILIO_AUTH_TOKEN).update(url+Object.keys(body).sort().map(k=>k+body[k]).join('')).digest('base64');
 const a=Buffer.from(signature),b=Buffer.from(expected);return a.length===b.length&&crypto.timingSafeEqual(a,b)&&body.AccountSid===env.TWILIO_ACCOUNT_SID;
}
// Read-only provider smoke check; never initiates a call or exposes credentials.
export async function checkVoiceProvider(env,fetcher=fetch){
 if(!webRtcConfigured(env))throw Error('Configure browser voice first');
 const base='https://api.twilio.com/2010-04-01/Accounts/'+env.TWILIO_ACCOUNT_SID;
 const get=async(path,user,secret)=>{const r=await fetcher(base+path,{headers:{Authorization:'Basic '+Buffer.from(user+':'+secret).toString('base64')},signal:AbortSignal.timeout(8000),redirect:'error'});if(!r.ok)throw Error('Provider rejected the read-only check');return r.json();};
 const [account,app]=await Promise.all([get('.json',env.TWILIO_ACCOUNT_SID,env.TWILIO_AUTH_TOKEN),get('/Applications/'+env.TWILIO_TWIML_APP_SID+'.json',env.TWILIO_API_KEY_SID,env.TWILIO_API_KEY_SECRET)]);
 const result={accountActive:account.status==='active',outboundWebhook:app.voice_url===webRtcUrl(env)&&app.voice_method==='POST',inbound:[]};
 if(incomingConfigured(env))result.inbound=await Promise.all(Object.keys(inboundRoutes(env)).map(async number=>{
  const d=await get('/IncomingPhoneNumbers.json?PhoneNumber='+encodeURIComponent(number),env.TWILIO_ACCOUNT_SID,env.TWILIO_AUTH_TOKEN);
  return {configured:Boolean(d.incoming_phone_numbers?.some(n=>n.phone_number===number&&n.voice_url===inboundUrl(env)&&n.voice_method==='POST'&&!n.voice_application_sid))};
 }));
 return result;
}
