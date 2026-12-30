import {sensitiveQuestion} from './structured-fields.js';
import {LANGUAGES} from './translations.js';
import {checkStructured} from './structured-form.js';
import { cleanRepeat } from './repeat.js';
import { choices, resolveAnswers } from './logic.js';
import { answerConstraint } from './field-rules.js';

export const DEFAULT_PUBLIC_CONSENT = 'I voluntarily agree to participate in this survey and allow my answers to be recorded and used for the stated research purpose.';
export const consentText = s => s.publicConsentText || DEFAULT_PUBLIC_CONSENT;
export function normalizeConsentTranslations(raw){
 if(!Array.isArray(raw)||raw.length>8)throw Error('Invalid consent translations');
 const seen=new Set();return raw.map(t=>{if(!t||!Object.hasOwn(LANGUAGES,t.lang)||seen.has(t.lang)||typeof t.text!=='string'||!t.text.trim()||t.text.trim().length>2000)throw Error('Enter one complete notice per supported language (1–2,000 characters)');seen.add(t.lang);return {lang:t.lang,text:t.text.trim()};});
}
export const consentTranslations=s=>(s.publicConsentTranslations||[]).map(t=>({lang:t.lang,text:t.text}));
export function localizedConsent(s,language='en'){if(language==='en')return consentText(s);return consentTranslations(s).find(t=>t.lang===language)?.text||null;}
export const consentVersion = s => s.publicConsentVersion || 1;
export const validPublicToken = value => typeof value === 'string' && /^(?:[a-f0-9]{24}|[a-f0-9]{48})$/i.test(value);
// Legacy ID links continue working only until an administrator disables or rotates them.
export const publicLookup = value => /^[a-f0-9]{48}$/i.test(value) ? {publicLinkToken:value,publicLink:true} :
 /^[a-f0-9]{24}$/i.test(value) ? {_id:value,publicLink:true,publicLinkToken:null} : null;
export const publicPath = s => s.publicLink ? '/p/' + (s.publicLinkToken || s._id) : null;
export function publicAvailability(s, now=new Date()){
 if(!s?.publicLink || s.suspended || s.archived || publicBlock(s))return false;
 if(s.opensAt&&new Date(s.opensAt)>now||s.closesAt&&new Date(s.closesAt)<=now)return false;
 return !s.limit||(s.count||0)<s.limit;
}
export function reservationFilter(s, now=new Date()){
 return {_id:s._id,publicLink:true,publicLinkToken:s.publicLinkToken||null,archived:{$ne:true},suspended:{$ne:true},identified:{$ne:true},
  qaRequired:s.qaRequired??null,
  project:s.project??null,
  'questions.type':{$nin:MEDIA},
  $and:[{$or:[{opensAt:null},{opensAt:{$lte:now}}]},{$or:[{closesAt:null},{closesAt:{$gt:now}}]},
   {$or:[{limit:null},{$expr:{$lt:[{$ifNull:['$count',0]},'$limit']}}]},
   consentVersion(s)===1?{$or:[{publicConsentVersion:null},{publicConsentVersion:1}]}:{publicConsentVersion:consentVersion(s)},
   (s.questionnaireVersion||1)===1?{$or:[{questionnaireVersion:null},{questionnaireVersion:1}]}:{questionnaireVersion:s.questionnaireVersion}]};
}
export const validSubmissionId = value => typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value);
export function publicPayload(s){
 const fields=['text','type','options','rows','required','shuffle','hint','min','max','minLength','maxLength','minChoices','maxChoices','skipIf','skipTo','relevanceSource','relevanceOp','relevanceValue','formula','translations','integerOnly','xls'];
 return {title:s.title,description:s.description,thanks:s.thanks,questions:s.questions.map(q=>Object.fromEntries(fields.filter(k=>q[k]!==undefined).map(k=>[k,q[k]]))),version:s.questionnaireVersion||1,consentText:consentText(s),consentTranslations:consentTranslations(s),consentVersion:consentVersion(s)};
}
export const MEDIA = ['photo', 'audio', 'video', 'file', 'signature'];
export const publicBlock = s => !s.questions?.length ? 'Add questions before sharing.' : s.questions.some(sensitiveQuestion) ? 'Public links do not support upload or recording questions.'
  : s.identified ? 'Public links do not support identified surveys.' : '';

function clean(q, v, allowMedia,storedMedia=false) {
  if(storedMedia&&MEDIA.includes(q.type))return typeof v==="string"&&v.length<=2000?v:"";
  if (allowMedia && MEDIA.includes(q.type)) {
    const pattern = q.type==='file' ? /^data:(application\/(pdf|msword|vnd\.[\w.-]+)|text\/(csv|plain)|image\/(png|jpeg));base64,/ : ['photo','signature'].includes(q.type) ? /^data:image\/jpeg;base64,/ : q.type==='video' ? /^data:video\/(webm|mp4)(;codecs=[\w.,"-]+)?;base64,/ : /^data:audio\/[\w.+-]+(;codecs=[\w.,-]+)?;base64,/;
    return typeof v==='string' && v.length<(q.type==='file'?2.8e6:3e6) && pattern.test(v) ? v : '';
  }
  if(q.type==='xlsform')return v??{};
  if (q.type === 'repeat') return cleanRepeat(q.options, v);
  if (q.type === 'matrix') return q.rows.map((_, r) => q.options.includes(v?.[r]) ? v[r] : '');
  if (q.type === 'multi' || q.type === 'ranking') {
    const list = Array.isArray(v) ? [...new Set(v)].filter(x => q.options.includes(x)) : [];
    return q.type === 'ranking' && list.length !== q.options.length ? [] : list;
  }
  if (['single', 'dropdown', 'rating', 'nps', 'yesno'].includes(q.type)) return choices(q).includes(v) ? v : '';
  if (q.type === 'date') return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '';
  if (q.type === 'number') return String(v??'').trim() !== '' && v != null && Number.isFinite(Number(v)) ? String(Number(v)) : '';
  if (q.type === 'email') return /^\S+@\S+\.\S+$/.test(v) ? String(v).slice(0, 200) : '';
  return String(v || '').slice(0, 2000);
}

export function checkAnswers(questions, input, {allowMedia=false,storedMedia=false}={}) {
  if(!Array.isArray(input)||input.length>questions.length)return {error:'Invalid answers'};
  const raw = input;
  const {values,shown}=resolveAnswers(questions,questions.map((q,i)=>q.type==='calculate'?'':clean(q,raw[i],allowMedia,storedMedia)));
  for (const [i, q] of questions.entries()) {
    if (!shown[i]) { values[i] = ''; continue; }
    if(q.type==='xlsform'){const checked=checkStructured(q.xls,values[i],{allowSensitive:allowMedia||storedMedia,stored:storedMedia});if(checked.error)return {error:q.text+': '+checked.error};values[i]=checked.value;continue;}
    const v = values[i], original=q.type==='calculate'?undefined:raw[i];
    const supplied=original!=null&&original!==''&&(!Array.isArray(original)||original.length>0);
    if(supplied&&['text','long','email','number','date'].includes(q.type)&&!['string','number'].includes(typeof original))return {error:`${q.text}: Invalid answer`};
    if(supplied&&typeof original==='string'&&original.length>2000&&!(allowMedia&&MEDIA.includes(q.type)))return {error:`${q.text}: Answer is too long`};
    if(supplied&&(v===''||Array.isArray(v)&&!v.length))return {error:`Please answer: ${q.text} (invalid response)`};
    const broken = answerConstraint(q, ['number', 'text', 'long'].includes(q.type) ? raw[i] : v);
    if (broken) return { error: `${q.text}: ${broken}` };
    if (q.type!=='calculate' && q.required && (v === '' || typeof v==='string'&&!v.trim() || v.length === 0 || (q.type === 'matrix' && v.some(x => !x)))) return { error: `Please answer: ${q.text}` };
  }
  return { values };
}
