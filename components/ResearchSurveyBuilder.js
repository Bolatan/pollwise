import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import SurveyBuilder from './SurveyBuilder';
import { api } from '../lib/api';
import { TEMPLATES } from '../lib/templates';
import { blank, fromStored, noSkip, prepare } from '../lib/survey-builder-state';

export default function ResearchSurveyBuilder({projects,bank,editingId,onCancelEdit,onSaved}) {
  const [title,setTitle]=useState(''), [qs,setQs]=useState([blank()]), [projectId,setProjectId]=useState(''),[qaRequired,setQA]=useState(true);
  const [preview,setPreview]=useState(false),[drag,setDrag]=useState(null),[closesAt,setCloses]=useState(''),[limit,setLimit]=useState('');
  const [error,setError]=useState(''),[saved,setSaved]=useState(null),[editing,setEditing]=useState(null),[saving,setSaving]=useState(false);
  const inFlight=useRef(false);
  const reset=()=>{setTitle('');setQs([blank()]);setPreview(false);setCloses('');setLimit('');setEditing(null);setError('');setDrag(null);};
  useEffect(()=>{
    let current=true;
    if(!editingId)return;
    setError('');setSaved(null);setEditing(null);setSaving(true);
    api('manage/'+editingId).then(({survey})=>{
      if(!current)return;
      setEditing(survey);setTitle(survey.title);setQs(survey.questions.map(fromStored));setPreview(false);
    }).catch(e=>{if(current)setError(e.message);}).finally(()=>{if(current)setSaving(false);});
    return()=>{current=false;};
  },[editingId]);
  const move=i=>setQs(old=>{const n=[...old];[n[i-1],n[i]]=[n[i],n[i-1]];return noSkip(n);});
  const drop=to=>{if(drag===null||drag===to)return;setQs(old=>{const n=[...old];n.splice(to,0,...n.splice(drag,1));return noSkip(n);});setDrag(null);};
  const create=async e=>{
    e.preventDefault();
    if(inFlight.current||saving)return;
    setError('');setSaved(null);
    if(!editing&&!projectId){setError('Choose a research project first');return;}
    if(!qs.length||qs.length>50){setError('Add 1 to 50 questions');return;}
    const payload={title:title.trim(),questions:qs.map(prepare)};
    if(!payload.title||payload.questions.some(q=>!q.text.trim())){setError('Enter a title and question text');return;}
    inFlight.current=true;setSaving(true);
    try{
      let response;
      if(editing){
        await api('questions/'+editing._id,{...payload,expectedVersion:editing.questionnaireVersion||1},'PUT');
        response={_id:editing._id,title:payload.title,project:editing.project};
      }else{
        response=await api('surveys',{...payload,projectId,qaRequired,closesAt:closesAt&&new Date(closesAt).toISOString(),limit:Number(limit)||null});
      }
      setSaved(response);reset();onCancelEdit();
      try{await onSaved?.();}catch{}
    }catch(e){setError(e.message||'Could not save survey');}
    finally{inFlight.current=false;setSaving(false);}
  };
  const builder={
    editing:editing?._id,title,setTitle,qs,preview,setPreview,setDrag,drop,move,
    edit:(i,k,v)=>setQs(old=>old.map((q,n)=>n===i?{...q,[k]:v}:q)),create,closesAt,setCloses,limit,setLimit,
    bank,onBank:q=>setQs(old=>[...old,{...blank(),text:q.text,type:q.type,options:(q.options||[]).join(', ')}]),
    onAdd:()=>setQs(old=>[...old,blank()]),
    onRemove:i=>setQs(old=>noSkip(old.filter((_,n)=>n!==i))),
    onChangeType:(i,type)=>setQs(old=>old.map((q,n)=>n===i?{...q,type,skipIf:'',skipTo:''}:q)),
    onTemplate:name=>{if(name==='blank'){setQs([blank()]);if(!editing)setTitle('');}else{setQs(TEMPLATES[name].map(q=>({...q})));if(!editing)setTitle(name);}setPreview(false);},
    onCancel:()=>{reset();onCancelEdit();},saving,hideMetadata:Boolean(editing),submitLabel:editing?'Save question changes':'Create linked survey',
    projectFields:editing?<p className="notice">Editing {editing.title}. Project: {editing.project||'Not linked'}. Existing project and consent settings are preserved.</p>:<>
      <label className="field"><span className="field-label">Research project</span><select required value={projectId} onChange={e=>setProjectId(e.target.value)} disabled={saving}><option value="">Select research project…</option>{projects.map(p=><option value={p._id} key={p._id}>{p.name}</option>)}</select></label>
      {!projects.length&&<p>Create a research project before creating its survey.</p>}
      <label className="check"><input type="checkbox" checked={qaRequired} onChange={e=>setQA(e.target.checked)} disabled={saving}/> QA required</label>
      <p>Respondent consent is required. The survey is automatically linked to the selected project and its corporate client.</p>
    </>
  };
  return <div>
    {saved&&<p role="status" className="notice">Saved {saved.title}{saved.project?' — '+saved.project:''}. <Link href={'/manage/'+saved._id}>Open settings</Link> or continue to Field operations.</p>}
    {editingId&&!editing?<div id="builder"><p role="status">{saving?'Loading survey…':error||'Survey unavailable.'}</p><button type="button" className="btn btn-outline" onClick={()=>{reset();onCancelEdit();setSaving(false);}}>Cancel editing</button></div>:<SurveyBuilder builder={builder} error={error} previewQuestions={qs.map(prepare)}/>}
  </div>;
}
