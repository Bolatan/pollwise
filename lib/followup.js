// Only explicit, version-bound mappings of non-free-text scalar answers may be
// prefilled. A current respondent must agree before prior case data is retrieved.
export const PREFILL_TYPES=['number','rating','nps','yesno','single','dropdown','multi','date'];
const same=(a,b)=>String(a)===String(b);
export function validatePrefill(source,target,mappings){
 if(!source||!target||same(source._id,target._id)||!source.project||source.project!==target.project||!source.companies?.length||!target.companies?.length||!source.companies.some(a=>target.companies.some(b=>same(a,b))))throw Error('Choose two surveys in the same project and company');
 if(!Array.isArray(mappings)||!mappings.length||mappings.length>20)throw Error('Add 1–20 mappings');
 const seen=new Set();
 return mappings.map(m=>{const a=m.from,b=m.to,q=source.questions[a],r=target.questions[b];if(!Number.isInteger(a)||!Number.isInteger(b)||!q||!r||q.type!==r.type||!PREFILL_TYPES.includes(q.type)||seen.has(b))throw Error('Map compatible, non-free-text fields only, each target once');seen.add(b);if(['single','dropdown','multi'].includes(q.type)&&!q.options.every(x=>r.options.includes(x)))throw Error('Target choices must include all source choices');return {from:a,to:b};});
}
export function prefillValues(source,target,response,config){
 if(!response?.consent||response.qaStatus&&response.qaStatus!=='approved'||(response.questionnaireVersion||1)!==config.sourceVersion||(target.questionnaireVersion||1)!==config.targetVersion||(source.questionnaireVersion||1)!==config.sourceVersion)return [];
 const mappings=validatePrefill(source,target,config.mappings);
 return mappings.filter(m=>response.values[m.from]!==undefined&&response.values[m.from]!==null&&response.values[m.from]!=='').map(m=>({index:m.to,value:response.values[m.from]}));
}
export const CALL_DISPOSITIONS=['no-answer','busy','callback','refused','wrong-number'];
export const validPhone=x=>typeof x==='string'&&/^\+?[0-9]{7,15}$/.test(x);
export const auditSelected=(uid,rate,digest)=>Number.isInteger(rate)&&rate>0&&rate<=100&&typeof uid==='string'&&digest(uid)<rate;
export const auditData=value=>typeof value==='string'&&value.length<2e6&&/^data:audio\/(webm|ogg|mp4|wav|mpeg)(;codecs=[\w.,-]+)?;base64,[A-Za-z0-9+/]+={0,2}$/.test(value);
// An optional installed SIP softphone may handle this URI. No automatic dialing.
export const sipDialUri=(phone,domain)=>validPhone(phone)&&typeof domain==='string'&&/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(domain)?'sip:'+phone+'@'+domain:'';
export const OFFLINE_PREFILL_TTL=48*60*60*1000;
export function offlinePrefillValues(source,target,response,config){
 if(response?.offlineReuseConsent!==true)return [];
 return prefillValues(source,target,response,config);
}
export function validPrefillSnapshot(snapshot,pkg,now=Date.now()){
 return Boolean(snapshot&&pkg?.form?.case?._id&&snapshot.caseId===pkg.form.case._id&&snapshot.version===pkg.form.questionnaireVersion&&Number.isFinite(snapshot.expiresAt)&&snapshot.expiresAt>now&&snapshot.expiresAt<=pkg.downloadedAt+OFFLINE_PREFILL_TTL+60000&&Array.isArray(snapshot.values)&&snapshot.values.length<=20);
}
