import { useRef, useState } from 'react';
import Link from 'next/link';
import { api } from '../lib/api';
import { TYPES, hasOptions } from '../lib/logic';
import { MAX_SURVEY_QUESTIONS, questionsFromDraft, validateImportedQuestions } from '../lib/questionnaire-import';

const reasons = {
  requested: 'Built-in template generated without AI.',
  manual_configured: 'Manual-only mode is enabled.',
  not_configured: 'AI is not configured. A built-in template was generated instead.',
  invalid_provider: 'The configured AI provider is invalid. A built-in template was generated instead.',
  rate_limit: 'The AI provider usage limit was reached. A built-in template was generated instead.',
  provider_unavailable: 'The AI provider is temporarily unavailable or credentials are invalid. A built-in template was generated instead.',
  incomplete_response: 'The AI provider returned an incomplete draft. A built-in template was generated instead.'
};
const lines = text => text.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);

export default function QuestionnaireAssistant({ canImport=false, onImported, projects }) {
  const [objective, setObjective] = useState('');
  const [draft, setDraft] = useState('');
  const [rawDirty,setRawDirty]=useState(false);
  const [questions,setQuestions]=useState([]);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [surveyError,setSurveyError]=useState('');
  const [surveys,setSurveys]=useState([]);
  const [destination,setDestination]=useState('new');
  const [title,setTitle]=useState(''),[projectId,setProjectId]=useState(''),[qaRequired,setQA]=useState(true);
  const [surveyId,setSurveyId]=useState('');
  const [saved,setSaved]=useState(null);
  const nextId=useRef(0);
  const submitting=useRef(false);

  const editable = q => ({ id:++nextId.current, text:q.text||'', type:q.type||'long', optionsText:(q.options||[]).join('\n'), rowsText:(q.rows||[]).join('\n'), required:q.required===true });
  const parse = text => {
    const parsed=questionsFromDraft(text);
    setQuestions(parsed.length?parsed.map(editable):[editable({})]);
    setRawDirty(false);
    setSaved(null);
    if(!parsed.length)setError('No numbered questions were recognised. Use the source draft to add questions manually.');
  };
  const refreshSurveys=async()=>{
    if(!canImport)return;
    try{setSurveys(await api('research/questionnaire-import'));setSurveyError('');}
    catch(e){setSurveyError(e.message||'Could not load existing surveys.');}
  };

  async function generate(e) {
    e.preventDefault();
    if (submitting.current) return;
    if(questions.length&&!window.confirm('Generate a new draft and replace the current editable questions?'))return;
    const mode = e.nativeEvent.submitter?.value === 'manual' ? 'manual' : 'ai';
    submitting.current=true;
    setBusy('generate');
    setError('');
    try {
      const next = await api('research/ai', { objective, mode });
      setDraft(next.draft);
      setResult(next);
      parse(next.draft);
      if(!title)setTitle(objective.trim().slice(0,200));
      await refreshSurveys();
    } catch (err) {
      setError(err.message || 'Could not generate a questionnaire. Try again.');
    } finally {
      submitting.current=false;
      setBusy('');
    }
  }

  const change=(id,field,value)=>{setQuestions(old=>old.map(q=>q.id===id?{...q,[field]:value}:q));setSaved(null);};
  const move=(i,direction)=>{setQuestions(old=>{const next=[...old];[next[i],next[i+direction]]=[next[i+direction],next[i]];return next;});setSaved(null);};
  const selected=surveys.find(s=>s._id===surveyId);
  const eligible=selected&&selected.count===0&&selected.questions+questions.length<=MAX_SURVEY_QUESTIONS;

  async function save(e) {
    e.preventDefault();
    if(!canImport||submitting.current||rawDirty||saved)return;
    setError('');
    let reviewed;
    try{reviewed=validateImportedQuestions(questions.map(q=>({text:q.text,type:q.type,required:q.required,options:lines(q.optionsText),rows:lines(q.rowsText)})));}
    catch(e){setError(e.message);return;}
    if(destination==='new'&&projects&&!projectId){setError('Select a research project');return;}
    if(destination==='new'&&!title.trim()){setError('Enter a survey title');return;}
    if(destination==='existing'&&!eligible){setError('Select a survey with no responses and sufficient question capacity');return;}
    submitting.current=true;
    setBusy('import');
    try{
      const response=await api('research/questionnaire-import',{destination,title,surveyId,expectedVersion:selected?.version,questions:reviewed,...(destination==='new'&&projects?{projectId,qaRequired}:{})});
      setSaved(response);
      await refreshSurveys();
      // Do not turn a successful write into a failure if the workspace refresh fails.
      try{await onImported?.();}catch{}
    }catch(e){setError(e.message||'Could not import the questions.');if(e.status===409)await refreshSurveys();}
    finally{submitting.current=false;setBusy('');}
  }

  return <>
    <form className="form-stack" onSubmit={generate}>
      <label className="field">
        <span className="field-label">Research objective (no personal data)</span>
        <textarea name="objective" required maxLength={2000} value={objective} onChange={e => setObjective(e.target.value)} disabled={Boolean(busy)}/>
      </label>
      <p>AI generation sends the objective to the configured provider. Use the built-in template to generate questions without an external AI service.</p>
      <div className="form-row">
        <button className="btn" type="submit" name="mode" value="ai" disabled={Boolean(busy) || !objective.trim()}>Generate with AI</button>
        <button className="btn btn-outline" type="submit" name="mode" value="manual" disabled={Boolean(busy) || !objective.trim()}>Use manual template</button>
      </div>
    </form>
    {busy && <p role="status">{busy==='generate'?'Generating draft…':'Importing reviewed questions…'}</p>}
    {result && <>
      <p role="status" className="notice">{result.source === 'manual' ? reasons[result.reason] || 'Built-in template generated.' : 'Draft generated by ' + (result.source === 'groq' ? 'Groq' : 'OpenAI') + ' (' + result.model + ').'}</p>
      <details>
        <summary>View or edit original draft text</summary>
        <label className="field">
          <span className="field-label">Draft text (number each question)</span>
          <textarea rows={12} value={draft} onChange={e=>{setDraft(e.target.value);setRawDirty(true);setSaved(null);}} disabled={Boolean(busy)}/>
        </label>
        <button className="btn btn-outline" type="button" disabled={Boolean(busy)||!draft.trim()} onClick={()=>{if(window.confirm('Replace the editable question list with questions from this text?')){setError('');parse(draft);}}}>Apply text to question list</button>
      </details>
      {rawDirty&&<p role="alert">Draft text has changed. Apply it to the question list before importing.</p>}
      <h3>Review and edit questions ({questions.length}/{MAX_SURVEY_QUESTIONS})</h3>
      <p>Check the wording, answer type and options. Only the reviewed question list below is imported.</p>
      <form className="form-stack" onSubmit={save}>
        {questions.map((q,i)=><article className="q-editor" key={q.id}>
          <div className="q-editor-head"><strong>Question {i+1}</strong><div className="form-row">
            {i>0&&<button className="btn btn-ghost btn-sm" type="button" disabled={Boolean(busy)} onClick={()=>move(i,-1)}>Move up</button>}
            {i<questions.length-1&&<button className="btn btn-ghost btn-sm" type="button" disabled={Boolean(busy)} onClick={()=>move(i,1)}>Move down</button>}
            <button className="btn btn-ghost btn-sm" type="button" disabled={Boolean(busy)} onClick={()=>{setQuestions(old=>old.filter(x=>x.id!==q.id));setSaved(null);}}>Remove</button>
          </div></div>
          <label className="field"><span className="field-label">Question text</span><textarea rows={2} required maxLength={1000} value={q.text} onChange={e=>change(q.id,'text',e.target.value)} disabled={Boolean(busy)}/></label>
          <label className="field"><span className="field-label">Answer type</span><select value={q.type} onChange={e=>change(q.id,'type',e.target.value)} disabled={Boolean(busy)}>{Object.entries(TYPES).map(([value,label])=><option value={value} key={value}>{label}</option>)}</select></label>
          {hasOptions(q.type)&&<label className="field"><span className="field-label">Answer options (one per line)</span><textarea required rows={3} value={q.optionsText} onChange={e=>change(q.id,'optionsText',e.target.value)} disabled={Boolean(busy)}/></label>}
          {q.type==='matrix'&&<label className="field"><span className="field-label">Statements (one per line)</span><textarea required rows={3} value={q.rowsText} onChange={e=>change(q.id,'rowsText',e.target.value)} disabled={Boolean(busy)}/></label>}
          <label className="check"><input type="checkbox" checked={q.required} onChange={e=>change(q.id,'required',e.target.checked)} disabled={Boolean(busy)}/> Required</label>
        </article>)}
        <button className="btn btn-outline" type="button" disabled={Boolean(busy)||questions.length>=MAX_SURVEY_QUESTIONS} onClick={()=>{setQuestions(old=>[...old,editable({})]);setSaved(null);}}>Add question</button>
        {canImport?<div className="form-stack">
          <h3>Import reviewed questions</h3>
          <label className="field"><span className="field-label">Destination</span><select value={destination} onChange={e=>{setDestination(e.target.value);setSaved(null);}} disabled={Boolean(busy)}><option value="new">Create new survey</option><option value="existing">Append to existing survey</option></select></label>
          {destination==='new'?<>
            <label className="field"><span className="field-label">Survey title</span><input required maxLength={200} value={title} onChange={e=>{setTitle(e.target.value);setSaved(null);}} disabled={Boolean(busy)}/></label>
            {projects&&<><label className="field"><span className="field-label">Research project</span><select required value={projectId} onChange={e=>{setProjectId(e.target.value);setSaved(null);}} disabled={Boolean(busy)}><option value="">Select project…</option>{projects.map(p=><option key={p._id} value={p._id}>{p.name}</option>)}</select></label><label className="check"><input type="checkbox" checked={qaRequired} onChange={e=>setQA(e.target.checked)} disabled={Boolean(busy)}/> QA required</label></>}
            <p>New surveys require respondent consent. {projects?'The selected project and its company are linked automatically. Assign field agents afterwards.':'Configure project, client and field assignments afterwards.'}</p>
          </>:<>
            <label className="field"><span className="field-label">Existing survey</span><select required value={surveyId} onChange={e=>{setSurveyId(e.target.value);setSaved(null);}} disabled={Boolean(busy)}><option value="">Select survey…</option>{surveys.map(s=><option key={s._id} value={s._id} disabled={s.count>0||s.questions+questions.length>MAX_SURVEY_QUESTIONS}>{s.title} — {s.questions} questions{s.count>0?' (has responses)':s.questions+questions.length>MAX_SURVEY_QUESTIONS?' (capacity exceeded)':''}</option>)}</select></label>
            <button type="button" className="btn btn-outline btn-sm" disabled={Boolean(busy)} onClick={refreshSurveys}>Refresh survey list</button>
            {surveyError&&<p role="alert" className="error">{surveyError}</p>}
            <p>Existing questions, settings and skip logic are retained. Surveys with responses must be duplicated first. Maximum 50 total questions.</p>
          </>}
          <button className="btn" disabled={Boolean(busy)||rawDirty||Boolean(saved)||questions.length<1||questions.length>MAX_SURVEY_QUESTIONS||(destination==='existing'&&!eligible)}>{destination==='new'?'Create survey from reviewed questions':'Append reviewed questions'}</button>
        </div>:<p>Only administrators can create or modify surveys. You can review and edit the draft here for an administrator.</p>}
      </form>
      {saved&&<div className="notice" role="status">{saved.imported} questions imported into {saved.title} (version {saved.version}){saved.project?' — '+saved.project:''}. <Link href={'/manage/'+saved._id}>Open survey settings</Link></div>}
    </>}
    {error && <p role="alert" className="error">{error}</p>}
  </>;
}
