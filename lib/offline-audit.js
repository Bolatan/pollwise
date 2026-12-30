import crypto from 'node:crypto';
export function signOfflineAuditSlot(secret,{survey,agent,version,selected,now=Date.now()}){
 const payload=Buffer.from(JSON.stringify({survey:String(survey),agent:String(agent),version,selected:Boolean(selected),slot:crypto.randomUUID(),expires:now+30*864e5})).toString('base64url');
 return payload+'.'+crypto.createHmac('sha256',secret).update('offline-audit:'+payload).digest('base64url');
}
export function verifyOfflineAuditSlot(secret,token,{survey,agent,version,now=Date.now()}){
 try{if(typeof token!=='string'||token.length>1000)return null;const [payload,sig,...rest]=token.split('.');if(rest.length||!sig)return null;const expected=crypto.createHmac('sha256',secret).update('offline-audit:'+payload).digest('base64url'),a=Buffer.from(sig),b=Buffer.from(expected);
  if(a.length!==b.length||!crypto.timingSafeEqual(a,b))return null;const d=JSON.parse(Buffer.from(payload,'base64url'));
  return d.survey===String(survey)&&d.agent===String(agent)&&d.version===version&&d.expires>now&&typeof d.selected==='boolean'?d:null;
 }catch{return null;}
}
