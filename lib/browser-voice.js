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
