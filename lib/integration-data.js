import {sensitiveQuestion} from './structured-fields.js';
// Integration datasets contain consented approved answers only. The route applies
// the access/consent filter; these pure functions also drop private media columns.
const media=new Set(['photo','audio','video','file','signature']);
const numeric=new Set(['number','rating','nps','calculate']);
const asText=v=>v==null?'':typeof v==='object'?JSON.stringify(v):String(v);
const scalar=(q,v)=>numeric.has(q.type)?v===''||v==null||!Number.isFinite(Number(v))?null:Number(v):asText(v);
export function integrationDataset(survey,rows,layout='wide'){
 const fields=survey.questions.map((q,i)=>({q,i})).filter(({q})=>!sensitiveQuestion(q));
 if(layout==='wide'){
  const columns=[{name:'response_id',label:'Response ID',type:'text'},{name:'created_at',label:'Collected at (UTC)',type:'text'},{name:'channel',label:'Collection channel',type:'text'},...fields.map(({q,i})=>({name:'q'+(i+1),label:q.text,type:numeric.has(q.type)?'number':'text'}))];
  return {columns,rows:rows.map(r=>[String(r._id),new Date(r.createdAt).toISOString(),r.source||'field',...fields.map(({q,i})=>scalar(q,r.values[i]))])};
 }
 if(layout!=='long')throw Error('Choose wide or long dataset');
 const columns=['response_id','field_path','value'].map(name=>({name,label:name,type:'text'})),out=[];
 function flatten(id,path,v){
  if(out.length>=50000)throw Error('Narrow the date range (maximum 50,000 long-format rows)');
  if(Array.isArray(v)){v.forEach((x,i)=>flatten(id,path+'['+(i+1)+']',x));return;}
  if(v&&typeof v==='object'){for(const [k,x] of Object.entries(v))flatten(id,path+'.'+k,x);return;}
  out.push([id,path,asText(v)]);
 }
 for(const r of rows)for(const {i} of fields)flatten(String(r._id),'q'+(i+1),r.values[i]);
 return {columns,rows:out};
}
export function integrationDateFilter(from,to){
 const filter={};
 for(const [key,raw] of [['$gte',from],['$lt',to]])if(raw!==undefined&&raw!==''){
  if(typeof raw!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(raw)||!Number.isFinite(Date.parse(raw))||new Date(raw).toISOString().slice(0,10)!==raw)throw Error('Use valid YYYY-MM-DD dates');
  const d=new Date(raw);if(key==='$lt')d.setUTCDate(d.getUTCDate()+1);filter[key]=d;
 }
 if(filter.$gte&&filter.$lt&&filter.$gte>=filter.$lt)throw Error('Start date must not follow end date');
 return filter;
}
