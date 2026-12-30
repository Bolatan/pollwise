import {compileStandardXPath,evaluateStandardXPath,xpathDocument,xpathElement} from './standard-xpath.js';
import {normalizePlugins,executablePlugin} from './field-plugins.js';
import {SENSITIVE_FIELDS,sensitiveValue,pluginSupports} from './structured-fields.js';
import {compileXPath,evaluateXPath,xpathBool} from './xpath.js';
// Restricted XLSForm profile with typed nested groups and repeat instances.
// Original canonical rows and optional versioned plugin manifests are stored.
const NAME=/^[A-Za-z_][A-Za-z0-9_]{0,63}$/;
const reserved=new Set(['__proto__','prototype','constructor']);
const valid=v=>typeof v==='string'&&NAME.test(v)&&!reserved.has(v);
const trim=v=>String(v??'').trim();
const fields=new Set(['type','name','label','hint','required','relevant','constraint','constraint_message','calculation','repeat_count','default','appearance','choice_filter','parameters']);
const types=new Set(['text','integer','decimal','date','time','datetime','select_one','select_multiple','calculate','note','barcode','begin_group','begin_repeat','end_group','end_repeat','range','rank',...SENSITIVE_FIELDS]);
const translationColumn=k=>/^(label|hint|constraint_message)::[^:]{1,80}$/.test(k);
function canonical(rows,allowed,limit,label,allowExtra=()=>false){
 if(!Array.isArray(rows)||rows.length>limit)throw Error('Too many '+label+' rows');
 return rows.map(r=>{if(!r||typeof r!=='object'||Array.isArray(r))throw Error('Invalid '+label+' row');
 const out={};for(const [k,v] of Object.entries(r)){if(!trim(v))continue;if(!allowed.has(k)&&!allowExtra(k))throw Error('Unsupported '+label+' column: '+k);if(typeof v!=='string'&&typeof v!=='number'&&typeof v!=='boolean')throw Error('Invalid cell');if(trim(v).length>1000)throw Error('Cell too long');out[k]=trim(v);}return out;}).filter(r=>Object.keys(r).length);
}
export function compileStructuredForm(input){
 const survey=canonical(input?.survey,fields,150,'survey',translationColumn),choices=canonical(input?.choices||[],new Set(['list_name','name','label']),1500,'choices',k=>/^label::[^:]{1,80}$/.test(k)||valid(k)&&!['image','audio','video','media'].includes(k));
 const settings=canonical(input?.settings||[],new Set(['form_title','form_id','version','default_language','xpath_engine']),1,'settings');
 const standard=settings[0]?.xpath_engine==='3.1';if(settings[0]?.xpath_engine&&!standard)throw Error('xpath_engine must be 3.1 or blank');
 const plugins=normalizePlugins(input?.plugins||[]);
 if(!survey.length)throw Error('Add survey rows');
 const external=canonical(input?.external||[],new Set(['dataset']),1500,'external',valid),datasets=new Map();
 if(JSON.stringify(external).length>300000)throw Error('External reference data exceeds 300 KB');
 for(const row of external){if(!valid(row.dataset)||Object.keys(row).length<2)throw Error('External rows need a safe dataset name and reference columns');const group=datasets.get(row.dataset)||[];group.push(row);datasets.set(row.dataset,group);}

 const lists=new Map();for(const c of choices){if(!valid(c.list_name)||!valid(c.name)||!c.label&&!Object.keys(c).some(k=>k.startsWith('label::')))throw Error('Invalid choice name or label');const list=lists.get(c.list_name)||[];if(list.some(x=>x.name===c.name))throw Error('Duplicate choice code');list.push(c);lists.set(c.list_name,list);}
 const names=new Set(),root=[],stack=[{kind:'root',children:root}];
 const compile=(s,dot=false,boolean=false)=>{
  if(!s)return null;if(!standard)return compileXPath(s,names,{dot});
  // Preserve the existing XLSForm extensions where a full expression belongs to
  // the legacy profile. Standard XPath syntax is otherwise evaluated by Fonto.
  if(/\b(?:selected|count-selected|selected-at|indexed-repeat|pulldata|coalesce|date-to-decimal|decimal-date-time|boolean-from-string|position)\s*\(/.test(s)){try{return compileXPath(s,names,{dot});}catch{}}
  return compileStandardXPath(s,names,{boolean,datasets});
 };
 for(const r of survey){
 const [kind,list,...extra]=(r.type||'').replace(/^(begin|end) (group|repeat)$/,'$1_$2').split(/\s+/);
 if(!types.has(kind)||extra.length||(!['select_one','select_multiple','rank'].includes(kind)&&list))throw Error('Unsupported XLSForm type: '+r.type);
 if(kind==='end_group'||kind==='end_repeat'){if(stack.length===1||stack.at(-1).kind!==kind.replace('end','begin')||Object.keys(r).some(k=>k!=='type'&&k!=='name'))throw Error('Unbalanced group / repeat');stack.pop();continue;}
 if(!valid(r.name)||names.has(r.name))throw Error('Use unique, safe field names: '+r.name);
 if(r.appearance&&!['minimal','multiline'].includes(r.appearance)&&!pluginSupports(r.appearance,kind)&&!executablePlugin(plugins,r.appearance,kind))throw Error('Unsupported appearance: '+r.appearance);
 if(r.appearance==='minimal'&&kind!=='select_one'||r.appearance==='multiline'&&kind!=='text')throw Error('Appearance does not match field type');
 const labels=Object.fromEntries(Object.entries(r).filter(([k])=>translationColumn(k)));
 const n={kind,name:r.name,label:r.label||Object.entries(labels).find(([k])=>k.startsWith('label::'))?.[1]||r.name,labels,hint:r.hint||'',appearance:r.appearance||'',plugin:executablePlugin(plugins,r.appearance,kind),relevant:compile(r.relevant,false,true),required:!r.required||/^(no|false|0)$/i.test(r.required)?null:/^(yes|true|1)$/i.test(r.required)?{value:true}:compile(r.required,false,true),constraint:compile(r.constraint,true,true),constraintMessage:r.constraint_message||'Value does not meet the form constraint',calculation:compile(r.calculation),repeatCount:compile(r.repeat_count),default:r.default};
 if(['begin_group','begin_repeat'].includes(kind)){if(r.calculation||r.constraint||r.required||r.default||kind==='begin_group'&&r.repeat_count)throw Error('Unsupported group rule');if(stack.length>=5)throw Error('Maximum four nested group levels');n.children=[];}
 else if(r.repeat_count||kind==='calculate'&&!n.calculation||kind!=='calculate'&&n.calculation||['note','calculate'].includes(kind)&&(r.required||r.constraint||r.default))throw Error('Unsupported field rule: '+r.name);
 if(['select_one','select_multiple','rank'].includes(kind)){n.options=lists.get(list);if(!n.options?.length)throw Error('Missing choices: '+list);if(r.choice_filter){const attrs=new Set(n.options.flatMap(o=>Object.keys(o).filter(k=>valid(k)&&!['list_name','name','label'].includes(k))));n.choiceFilter=compileXPath(r.choice_filter,names,{bareNames:attrs});}}else if(r.choice_filter)throw Error('Choice filter requires a select question');
 if(SENSITIVE_FIELDS.has(kind)&&(r.default||r.calculation||r.constraint))throw Error('Sensitive fields cannot have defaults, calculations or constraints');
 if(kind==='range'){const params=Object.fromEntries((r.parameters||'start=0 end=10 step=1').split(/\s+/).map(x=>x.split('=')));const [start,end,step]=['start','end','step'].map(k=>Number(params[k]));if(Object.keys(params).some(k=>!['start','end','step'].includes(k))||![start,end,step].every(Number.isFinite)||start>=end||step<=0||(end-start)/step>10000)throw Error('Invalid range parameters');n.range={start,end,step};}else if(r.parameters)throw Error('Parameters supported for range fields only');
 if(n.default!==undefined){if(n.default.startsWith('=')||n.default.includes('${')){n.defaultExpression=compile(n.default.startsWith('=')?n.default.slice(1):n.default);}else{const val=scalar(n,['select_multiple','rank'].includes(kind)?n.default.split(/\s+/):n.default);if(val===null)throw Error('Invalid default: '+r.name);}}
 stack.at(-1).children.push(n);names.add(n.name);if(n.children)stack.push(n);
 }
 if(stack.length!==1||!root.length)throw Error('Unclosed or empty form');
 function check(nodes){for(const n of nodes)if(n.children){if(!n.children.length)throw Error('Empty group: '+n.name);check(n.children);}}check(root);
 const languages=[...new Set([...survey,...choices].flatMap(r=>Object.keys(r).filter(translationColumn).map(k=>k.split('::')[1])))];
 if(settings[0]?.default_language&&!languages.includes(settings[0].default_language))throw Error('Default language not present in translation columns');
 Object.defineProperties(root,{datasets:{value:datasets},standard:{value:standard},rootName:{value:valid(settings[0]?.form_id)?settings[0].form_id:'data'}});return {source:{survey,choices,...(settings.length?{settings}:{}),...(external.length?{external}:{}),...(plugins.length?{plugins}:{})},nodes:root,languages,defaultLanguage:settings[0]?.default_language||''};
}
function scalar(n,v,options={}){
 if(SENSITIVE_FIELDS.has(n.kind))return sensitiveValue(n.kind,v,options);
 if(v==null||v==='')return '';
 if(n.kind==='select_multiple'||n.kind==='rank'){if(!Array.isArray(v)||v.length>n.options.length||v.some(x=>typeof x!=='string'||!n.options.some(o=>o.name===x))||new Set(v).size!==v.length||n.kind==='rank'&&options.validate&&v.length!==n.options.length)return null;return v;}
 if(typeof v!=='string'&&typeof v!=='number')return null;
 const s=String(v);if(s.length>2000)return null;
 if(n.appearance==='fs:colour'&&!/^#[a-f0-9]{6}$/i.test(s))return null;
 if(n.kind==='range'){const x=Number(s),{start,end,step}=n.range;return Number.isFinite(x)&&x>=start&&x<=end&&Math.abs((x-start)/step-Math.round((x-start)/step))<1e-7?String(x):null;}
 if(n.kind==='select_one')return n.options.some(o=>o.name===s)?s:null;
 if(['integer','decimal'].includes(n.kind)){const x=Number(s);return s.trim()&&Number.isFinite(x)&&Math.abs(x)<=1e15&&(n.kind!=='integer'||Number.isInteger(x))?String(x):null;}
 if(n.kind==='date')return /^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s?s:null;
 if(n.kind==='time')return /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(s)?s:null;
 if(n.kind==='datetime')return /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(s)&&Number.isFinite(Date.parse(s+'Z'))?s:null;
 return s;
}
const obj=v=>v&&typeof v==='object'&&!Array.isArray(v)?v:{};
const supplied=v=>v!==''&&v!=null&&(!Array.isArray(v)||v.length>0);
const own=(o,k)=>Object.hasOwn(o,k)?o[k]:undefined;
// Traversal returns canonical values and render metadata; all calculations and
// branch/constraint checks are repeated server-side, independent of client state.
export function resolveStructured(nodes,input,{validate=false,allowSensitive=true,stored=false}={}){
 let count=0;const errors=[];
 const xmlRoot=nodes.standard?xpathDocument(nodes.rootName):null;
 const evalAt=(ast,scope,context,current='',choice={})=>ast.standard?evaluateStandardXPath(ast,scope,context):evaluateXPath(ast,scope,current,choice);
 function run(list,raw,parent,path,xmlParent){
 const values={},scope={...parent},metadata=[];
 for(let n of list){
 if(++count>2000)throw Error('Form instance exceeds 2,000 fields');
 const candidate=xmlParent?xpathElement(xmlParent,n.name):null;
 if(n.relevant&&!xpathBool(evalAt(n.relevant,scope,candidate))){candidate?.remove();continue;}
 if(n.choiceFilter)n={...n,options:n.options.filter(o=>xpathBool(evaluateXPath(n.choiceFilter,scope,'',o)))};
 const key=path+n.name,rawValue=own(obj(raw),n.name);let value,children,repeatCount;
 if(n.kind==='begin_group'){const r=run(n.children,rawValue,scope,key+'.',candidate);value=r.values;Object.assign(scope,r.scope);children=r.metadata;}
 else if(n.kind==='begin_repeat'){
 const rows=Array.isArray(rawValue)?rawValue:[];
 if(rows.length>30)errors.push(key+': maximum 30 repeat entries');
 if(n.repeatCount){const c=Number(evalAt(n.repeatCount,scope,candidate));if(!Number.isInteger(c)||c<0||c>30){errors.push(key+': repeat count must be 0–30');repeatCount=0;}else repeatCount=c;}
 candidate?.remove();
 const len=repeatCount??Math.min(rows.length,30);if(validate&&repeatCount!=null&&rows.length>len)errors.push(key+': repeat count changed');
 const collected={};children=[];value=[];
 for(let i=0;i<len;i++){const r=run(n.children,rows[i],{...scope,$position:i+1,$last:len},key+'['+(i+1)+'].',xmlParent?xpathElement(xmlParent,n.name):null);value.push(r.values);children.push(r.metadata);for(const k of Object.keys(collected))collected[k].push(Object.hasOwn(r.scope,k)?r.scope[k]:'');for(const [k,v] of Object.entries(r.scope))if(!k.startsWith('$')&&!Object.hasOwn(scope,k)&&!Object.hasOwn(collected,k))collected[k]=[...Array(i).fill(''),v];}
 Object.assign(scope,collected);
 }else if(n.kind==='note'){candidate?.remove();metadata.push({n,key});continue;}
 else if(n.kind==='calculate'){const calc=evalAt(n.calculation,scope,candidate);value=typeof calc==='number'?(Number.isFinite(calc)&&Math.abs(calc)<=1e15?Number(calc.toPrecision(12)):''):typeof calc==='boolean'?calc:String(calc??'').slice(0,2000);}
 else {const dynamic=n.defaultExpression?evalAt(n.defaultExpression,scope,candidate):undefined;const fallback=n.defaultExpression?(['select_multiple','rank'].includes(n.kind)?(Array.isArray(dynamic)?dynamic:String(dynamic??'').split(/\s+/).filter(Boolean)):dynamic):n.default!==undefined?(['select_multiple','rank'].includes(n.kind)?n.default.split(/\s+/):n.default):'';value=scalar(n,rawValue===undefined?fallback:rawValue,{allowSensitive,stored,validate});if(value===null){errors.push(key+': invalid answer');value='';}
 if(candidate)candidate.textContent=SENSITIVE_FIELDS.has(n.kind)?(supplied(value)?'captured':''):Array.isArray(value)?value.join(' '):String(value??'');
 if(n.required&&xpathBool(evalAt(n.required,scope,candidate))&&!supplied(value))errors.push(key+': required answer');
 if(n.constraint&&supplied(value)&&!xpathBool(evalAt(n.constraint,scope,candidate,value)))errors.push(key+': '+n.constraintMessage);}
 if(candidate&&n.kind==='calculate')candidate.textContent=String(value??'');
 values[n.name]=value;scope[n.name]=SENSITIVE_FIELDS.has(n.kind)?(supplied(value)?'captured':''):n.kind==='begin_repeat'?value.map(()=> 'row'):n.children?'group':value;metadata.push({n,key,value,children,repeatCount});
 }
 return {values,scope,metadata};
 }
 const r=run(nodes,input,{$datasets:nodes.datasets||new Map()},'',xmlRoot);return {...r,errors};
}
export function checkStructured(source,value,{allowSensitive=false,stored=false}={}){
 try{if(value!=null&&value!==''&&(typeof value!=='object'||Array.isArray(value)))return {error:'Invalid structured response'};
 const {nodes}=compileStructuredForm(source),r=resolveStructured(nodes,value,{validate:true,allowSensitive,stored});
 return r.errors.length?{error:r.errors[0]}:{value:r.values};
 }catch(e){return {error:e.message};}
}
export function importStructuredForm(survey,choices=[],settings=[],external=[],plugins=[]){const {source}=compileStructuredForm({survey,choices,settings,external,plugins});return [{type:'xlsform',text:source.settings?.[0]?.form_title||'Structured XLSForm',required:true,options:[],rows:[],xls:source}];}
