export const LANGUAGES={yo:'Yoruba',ha:'Hausa',ig:'Igbo',pcm:'Nigerian Pidgin',fr:'French',ar:'Arabic',es:'Spanish',pt:'Portuguese'};
const plain=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
export function normalizeTranslations(q){
 if(q.translations==null)return undefined;
 const raw=q.translations;
 if(!Array.isArray(raw)||raw.length>8)throw Error('Invalid translations');
 const seen=new Set();
 return raw.map(t=>{
  if(!t||!Object.hasOwn(LANGUAGES,t.lang)||seen.has(t.lang))throw Error('Choose a unique supported language');
  seen.add(t.lang);
  const out={lang:t.lang,text:plain(t.text,1000),hint:plain(t.hint,500)};
  const opts=Array.isArray(t.options)?t.options:typeof t.options==='string'?t.options.split(','):[];
  if(opts.some(v=>plain(v,200))){if(opts.length!==(q.options||[]).length||opts.some(v=>!plain(v,200)))throw Error('Translate each choice in the original order');out.options=opts.map(v=>plain(v,200));}
  return out;
 }).filter(t=>t.text||t.hint||t.options?.length);
}
export const availableLanguages=questions=>['en',...Object.keys(LANGUAGES).filter(lang=>questions.some(q=>q.translations?.some(t=>t.lang===lang)))];
export const translated=(q,lang)=>{const t=q.translations?.find(x=>x.lang===lang);return {text:t?.text||q.text,hint:t?.hint||q.hint,option:v=>t?.options?.[q.options?.indexOf(v)]||v};};
