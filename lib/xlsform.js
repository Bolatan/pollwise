// Deliberately limited XLSForm interchange. Unsupported constructs fail loudly rather than silently losing logic.
import { normalizeQuestionRules } from './field-rules.js';
const supported={text:'text',integer:'number',decimal:'number',date:'date',barcode:'barcode',calculate:'calculate',image:'photo',audio:'audio',video:'video',file:'file'};
const clean=v=>String(v??'').trim();
const validName=s=>/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(s);
export function importXlsRows(survey,choices=[]){
 if(!Array.isArray(survey)||survey.length<1||survey.length>50||choices.length>1500)throw Error('Use 1–50 survey rows and at most 1,500 choices');
 const names=[],lists=new Map(),questions=[];
 for(const c of choices){const list=clean(c.list_name),name=clean(c.name),label=clean(c.label);if(!validName(list)||!validName(name)||!label||label.includes(','))throw Error('Invalid or comma-containing choice label');const arr=lists.get(list)||[];if(arr.some(x=>x.name===name||x.label===label))throw Error('Duplicate choice');arr.push({name,label});lists.set(list,arr);}
 for(const r of survey){
  const raw=clean(r.type),name=clean(r.name),label=clean(r.label)||name;const [kind,list]=raw.split(/\s+/);if(!validName(name)||names.includes(name)||!label)throw Error('Unique field name and label required');
  if(Object.keys(r).some(k=>!['type','name','label','hint','required','relevant','calculation'].includes(k)&&clean(r[k])))throw Error('Unsupported XLSForm setting on '+name+'; use the FieldSense builder');
  const type=kind==='select_one'?'single':kind==='select_multiple'?'multi':supported[kind];if(!type)throw Error('Unsupported XLSForm field type: '+raw);
  const opts=list?lists.get(list):null;if(['single','multi'].includes(type)&&(!opts||opts.length<2))throw Error('Missing choices for '+name);
  if(clean(r.required)&&!/^(yes|true|1|no|false|0)$/i.test(clean(r.required)))throw Error('Unsupported conditional required on '+name);
  const q={text:label,type,integerOnly:kind==='integer',required:/^(yes|true|1)$/i.test(clean(r.required)),options:opts?.map(x=>x.label)||[],rows:[],hint:clean(r.hint)};
  const translateRef=(_,ref)=>{const i=names.indexOf(ref);if(i<0)throw Error('Reference must be to an earlier field: '+ref);return 'q'+(i+1);};
  if(type==='calculate')q.formula=clean(r.calculation).replace(/\$\{([A-Za-z][A-Za-z0-9_]*)\}/g,translateRef);
  else if(clean(r.calculation))throw Error('Calculation must use calculate type');
  if(clean(r.relevant)){const m=clean(r.relevant).match(/^\$\{([A-Za-z][A-Za-z0-9_]*)\}\s*(=|!=|>=|<=)\s*(?:'([^']*)'|"([^"]*)"|(-?[0-9.]+))$/);if(!m)throw Error('Unsupported relevance expression on '+name);const src=names.indexOf(m[1]);if(src<0)throw Error('Relevance must reference an earlier field');let value=m[3]??m[4]??m[5];if(questions[src].type==='single'){const old=survey[src];value=lists.get(clean(old.type).split(/\s+/)[1])?.find(v=>v.name===value)?.label||value;}q.relevanceSource=src;q.relevanceOp=({'=':'eq','!=':'ne','>=':'gte','<=':'lte'})[m[2]];q.relevanceValue=value;}
  names.push(name);questions.push(q);
 }
 return normalizeQuestionRules(questions);
}
export function exportXlsRows(questions){
 const survey=[],choices=[],types={text:'text',long:'text',number:'decimal',date:'date',barcode:'barcode',calculate:'calculate',photo:'image',audio:'audio',video:'video',file:'file',single:'select_one',dropdown:'select_one',multi:'select_multiple'};
 questions.forEach((q,i)=>{
  const type=q.type==='number'&&q.integerOnly?'integer':types[q.type];if(!type)throw Error('Cannot export '+q.type+' to the supported XLSForm subset');
  if(q.skipIf||q.shuffle||q.min!=null||q.max!=null||q.minLength!=null||q.maxLength!=null||q.minChoices!=null||q.maxChoices!=null||q.minSeconds||q.translations?.length||q.qaMin!=null||q.qaMax!=null)throw Error('Unsupported XLSForm export rules on question '+(i+1)+'; use JSON backup instead.');
  const name='q'+(i+1),list='choices_'+name,has=type.startsWith('select_');
  const row={type:has?type+' '+list:type,name,label:q.text,hint:q.hint||'',required:q.required?'yes':''};
  if(has)q.options.forEach((label,j)=>choices.push({list_name:list,name:'v'+(j+1),label}));
  if(q.type==='calculate')row.calculation=q.formula.replace(/\bq(\d+)\b/g,(_,n)=>'\$'+'{q'+n+'}');
  if(q.relevanceSource!=null&&q.relevanceSource!==''){const source=questions[q.relevanceSource],op=({eq:'=',ne:'!=',gte:'>=',lte:'<='})[q.relevanceOp];if(!op)throw Error('Unsupported relevance operator');let val=q.relevanceValue;if(['single','dropdown'].includes(source.type)){const j=source.options.indexOf(val);if(j<0)throw Error('Invalid choice relevance');val='v'+(j+1);}if(val.includes("'"))throw Error('Unsupported apostrophe in relevance');row.relevant='\$'+'{q'+(Number(q.relevanceSource)+1)+'} '+op+' \''+val+'\'';}
  survey.push(row);
 });return {survey,choices};
}
