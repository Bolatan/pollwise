import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import FormInterchange from './FormInterchange';
import SurveyBuilder from './SurveyBuilder';
import { api } from '../lib/api';
import { datasetChoices } from '../lib/dataset';
import { TEMPLATES } from '../lib/templates';
import { blank, fromStored, noSkip, prepare } from '../lib/survey-builder-state';

export default function ResearchSurveyBuilder({projects,bank,editingId,onCancelEdit,onSaved}) {
  const [title,setTitle]=useState(''), [qs,setQs]=useState([blank()]), [projectId,setProjectId]=useState(''),[qaRequired,setQA]=useState(true);
  const [preview,setPreview]=useState(false),[drag,setDrag]=useState(null),[closesAt,setCloses]=useState(''),[limit,setLimit]=useState('');
  const [error,setError]=useState(''),[saved,setSaved]=useState(null),[editing,setEditing]=useState(null),[saving,setSaving]=useState(false);
  const inFlight=useRef(false);
  const [datasets,setDatasets]=useState([]),[dataset,setDataset]=useState(null),[column,setColumn]=useState('');
  const selectedProject=editing?projects.find(p=>p.name===editing.project)?._id:projectId;
  useEffect(()=>{let active=true;setDataset(null);setColumn('');setDatasets([]);if(selectedProject)api('research/datasets').then(d=>{if(active)setDatasets(d.datasets.filter(x=>x.project===selectedProject));}).catch(()=>{});return()=>{active=false;};},[selectedProject]);
  const addChoices=()=>{try{const options=datasetChoices(dataset.rows,Number(column));setQs(old=>{if(old.length>=50)return old;return [...old,{...blank(),type:'dropdown',text:dataset.columns[Number(column)],options:options.join(', ')}];});setError('');}catch(e){setError(e.message);}};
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
    datasetFields:datasets.length>0&&<details className="skip-box"><summary>Add choices from a reference dataset</summary><div className="field-grid"><label className="field"><span className="field-label">Dataset</span><select value={dataset?._id||''} onChange={async e=>{const id=e.target.value;setDataset(null);setColumn('');if(id)try{const d=await api('research/datasets/'+id);if(d.project===selectedProject)setDataset(d);}catch(x){setError(x.message);}}}><option value="">Choose dataset</option>{datasets.map(d=><option key={d._id} value={d._id}>{d.name}</option>)}</select></label>{dataset&&<label className="field"><span className="field-label">Choice column</span><select value={column} onChange={e=>setColumn(e.target.value)}><option value="">Choose column</option>{dataset.columns.map((v,i)=><option value={i} key={i}>{v}</option>)}</select></label>}</div><button type="button" className="btn btn-outline btn-sm" disabled={!dataset||column===''||qs.length>=50} onClick={addChoices}>Add dropdown question</button><p>Options are copied into the questionnaire version; editing the dataset does not change published questions.</p></details>,
    projectFields:editing?<p className="notice">Editing {editing.title}. Project: {editing.project||'Not linked'}. Existing project and consent settings are preserved.</p>:<>
      <label className="field"><span className="field-label">Research project</span><select required value={projectId} onChange={e=>setProjectId(e.target.value)} disabled={saving}><option value="">Select research project…</option>{projects.map(p=><option value={p._id} key={p._id}>{p.name}</option>)}</select></label>
      {!projects.length&&<p>Create a research project before creating its survey.</p>}
      <label className="check"><input type="checkbox" checked={qaRequired} onChange={e=>setQA(e.target.checked)} disabled={saving}/> QA required</label>
      <p>Respondent consent is required. The survey is automatically linked to the selected project and its corporate client.</p>
    </>
  };
  return <div>
    <FormInterchange questions={qs.map(prepare)} onImport={list=>{setQs(list.map(fromStored));setPreview(false);}}/>
    {saved&&<p role="status" className="notice">Saved {saved.title}{saved.project?' — '+saved.project:''}. <Link href={'/manage/'+saved._id}>Open settings</Link> or continue to Field operations.</p>}
    {editingId&&!editing?<div id="builder"><p role="status">{saving?'Loading survey…':error||'Survey unavailable.'}</p><button type="button" className="btn btn-outline" onClick={()=>{reset();onCancelEdit();setSaving(false);}}>Cancel editing</button></div>:<SurveyBuilder builder={builder} error={error} previewQuestions={qs.map(prepare)}/>}
  </div>;
}
