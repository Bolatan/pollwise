import {resolveAnswers} from './logic.js';
const numeric=new Set(['number','rating','nps','calculate']),categorical=new Set(['single','dropdown','multi','yesno']);
export const comparable=q=>numeric.has(q?.type)?'numeric':categorical.has(q?.type)?'categorical':null;
export function normalizeComparison(input){
 const selections=input?.selections;
 if(!Array.isArray(selections)||selections.length<1||selections.length>5||selections.some(s=>typeof s.survey!=='string'||!/^[a-f0-9]{24}$/i.test(s.survey)||!Number.isInteger(s.question)||s.question<0||s.question>150||!Number.isInteger(s.version)||s.version<1))throw Error('Select 1–5 survey questions and questionnaire versions');
 if(new Set(selections.map(s=>s.survey+':'+s.question)).size!==selections.length)throw Error('Duplicate question selection');
 return {selections:selections.map(({survey,question,version})=>({survey,question,version})),from:input.from||'',to:input.to||''};
}
const quantile=(sorted,p)=>{if(!sorted.length)return null;const i=(sorted.length-1)*p,j=Math.floor(i);return sorted[j]+(sorted[Math.ceil(i)]-sorted[j])*(i-j);};
const rounded=n=>n===null?null:Math.round(n*1000)/1000;
export function comparisonMetric(survey,index,rows){
 const q=survey.questions[index],kind=comparable(q);if(!kind)throw Error('Choose numeric or fixed-choice questions');
 const vals=[],counts=new Map();let visible=0,missing=0,excluded=0;
 for(const r of rows){if(r.consent!==true||r.qaStatus&&r.qaStatus!=='approved'||(r.questionnaireVersion||1)!==(survey.questionnaireVersion||1)){excluded++;continue;}
  const resolved=resolveAnswers(survey.questions,r.values||[]);if(!resolved.shown[index])continue;visible++;
  const v=resolved.values[index];if(v==null||v===''||Array.isArray(v)&&!v.length){missing++;continue;}
  if(kind==='numeric'){const n=Number(v);if(Number.isFinite(n))vals.push(n);else missing++;}
  else{const options=q.type==='yesno'?['Yes','No','yes','no']:q.options||[];const selected=(Array.isArray(v)?v:[v]).filter(x=>options.includes(x));if(!selected.length){missing++;continue;}for(const x of new Set(selected))counts.set(x,(counts.get(x)||0)+1);}
 }
 if(kind==='categorical')return {kind,visible,missing,excluded,answered:visible-missing,counts:[...counts].map(([label,count])=>({label,count,percent:rounded(100*count/Math.max(1,visible-missing))}))};
 vals.sort((a,b)=>a-b);const mean=vals.length?vals.reduce((s,n)=>s+n,0)/vals.length:null,q1=quantile(vals,.25),q3=quantile(vals,.75),iqr=q3-q1;
 return {kind,visible,missing,excluded,answered:vals.length,mean:rounded(mean),median:rounded(quantile(vals,.5)),min:vals[0]??null,max:vals.at(-1)??null,q1:rounded(q1),q3:rounded(q3),sd:mean===null?null:rounded(Math.sqrt(vals.reduce((s,n)=>s+(n-mean)**2,0)/vals.length)),outliers:vals.length>=10?vals.filter(n=>n<q1-1.5*iqr||n>q3+1.5*iqr).length:null};
}
