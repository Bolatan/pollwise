import {useMemo,useState} from 'react';
import {compileStructuredForm,resolveStructured} from '../lib/structured-form';
export default function StructuredForm({source,value,onChange,name}){
 const [lang,setLang]=useState('');
 const compiled=useMemo(()=>{try{return compileStructuredForm(source);}catch(e){return {error:e.message};}},[source]);
 if(compiled.error)return <p role="alert">{compiled.error}</p>;
 let form;try{form=resolveStructured(compiled.nodes,value);}catch(e){return <p role="alert">{e.message}</p>;}
 const currentLanguage=lang||compiled.defaultLanguage||'';const translated=(obj,field,fallback)=>obj?.[field+'::'+currentLanguage]||fallback;
 const render=(rows,values,change)=>rows.map(m=>{
 const {n,key,value:v,children,repeatCount}=m,set=x=>change({...values,[n.name]:x});
 if(n.kind==='begin_group')return <fieldset className="card form-stack" key={key}><legend>{translated(n.labels,"label",n.label)}</legend>{render(children,v,set)}</fieldset>;
 if(n.kind==='begin_repeat')return <fieldset className="card form-stack" key={key}><legend>{translated(n.labels,"label",n.label)}</legend>{children.map((r,i)=><fieldset className="form-stack" key={i}><legend>Entry {i+1}</legend>{render(r,v[i],x=>set(v.map((old,j)=>i===j?x:old)))}{repeatCount==null&&<button type="button" className="btn btn-outline btn-sm" onClick={()=>set(v.filter((_,j)=>i!==j))}>Remove entry</button>}</fieldset>)}{repeatCount==null&&<button type="button" className="btn btn-sm" disabled={v.length>=30} onClick={()=>set([...v,{}])}>Add entry</button>}</fieldset>;
 if(n.kind==='note')return <p key={key}>{translated(n.labels,"label",n.label)}</p>;
 if(n.kind==='calculate')return <p key={key}>{translated(n.labels,"label",n.label)}: <output>{String(v??'')}</output></p>;
 return <div className="form-stack" key={key}><label className="field"><span className="field-label">{translated(n.labels,"label",n.label)}</span>{n.kind==='select_one'?<select value={v||''} onChange={e=>set(e.target.value)}><option value="">Choose one</option>{n.options.map(o=><option key={o.name} value={o.name}>{translated(o,"label",o.label||o.name)}</option>)}</select>:n.kind==='select_multiple'?<span className="form-stack">{n.options.map(o=><label className="check" key={o.name}><input type="checkbox" checked={Array.isArray(v)&&v.includes(o.name)} onChange={e=>set(e.target.checked?[...(Array.isArray(v)?v:[]),o.name]:v.filter(x=>x!==o.name))}/>{translated(o,"label",o.label||o.name)}</label>)}</span>:n.appearance==='multiline'?<textarea value={v??''} maxLength={2000} onChange={e=>set(e.target.value)}/>:<input type={n.kind==='integer'||n.kind==='decimal'?'number':n.kind==='datetime'?'datetime-local':['date','time'].includes(n.kind)?n.kind:'text'} step={n.kind==='decimal'?'any':undefined} maxLength={2000} value={v??''} onChange={e=>set(e.target.value)}/>}</label>{translated(n.labels,"hint",n.hint)&&<p className="field-hint">{translated(n.labels,"hint",n.hint)}</p>}</div>;
 });
 return <div className="form-stack" aria-label={name}>{compiled.languages.length>0&&<label className="field">Form language<select value={currentLanguage} onChange={e=>setLang(e.target.value)}><option value="">Default</option>{compiled.languages.map(l=><option key={l}>{l}</option>)}</select></label>}{render(form.metadata,form.values,onChange)}{form.errors.length>0&&<details><summary>{form.errors.length} validation item(s)</summary>{form.errors.slice(0,20).map((e,i)=><p key={i}>{e}</p>)}</details>}</div>;
}
