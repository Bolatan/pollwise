import {LANGUAGES} from '../lib/translations';
import { TEMPLATES } from '../lib/templates';
import { TYPES, hasOptions, canSkip, relevanceOperators } from '../lib/logic';
import { constraintTypes } from '../lib/field-rules';
import Preview from './Preview';
import { IconGrip } from './Icons';

export default function SurveyBuilder({ builder, clients = [], error, previewQuestions }) {
  const { editing, title, setTitle, qs, preview, setPreview, setDrag, drop, move, edit, create,
    onAdd, onRemove, onChangeType, onTemplate, onCancel, closesAt, setCloses, limit, setLimit, client, setClient } = builder;
  return <section className="builder" id="builder" aria-labelledby="builder-title">
    <div className="section-head">
      <div>
        <p className="eyebrow">{editing ? 'Editing' : 'Create'}</p>
        <h2 id="builder-title">{editing ? 'Edit survey' : 'New survey'}</h2>
      </div>
      {editing && <button type="button" className="btn btn-ghost btn-sm" onClick={onCancel}>Cancel editing</button>}
    </div>
    <form onSubmit={create} className="builder-form">
      {builder.projectFields}
      {builder.datasetFields}
      <div className="builder-top">
        <label className="field">
          <span className="field-label">Start from a template</span>
          <select value="" onChange={e => { if (e.target.value) onTemplate(e.target.value); }}>
            <option value="" disabled>Choose how to start</option>
            <option value="blank">Blank survey (no template)</option>
            {Object.keys(TEMPLATES).map(t => <option key={t}>{t}</option>)}
          </select>
        </label>
        <label className="field">
          <span className="field-label">Survey title</span>
          <input value={title} onChange={e => setTitle(e.target.value)} required placeholder="e.g. Event feedback" />
        </label>
      </div>
      {builder.bank?.length>0&&<label className="field"><span className="field-label">Add from question bank</span><select value="" onChange={e=>{const q=builder.bank.find(q=>q._id===e.target.value);if(q)builder.onBank(q);}}><option value="">Choose saved question</option>{builder.bank.map(q=><option key={q._id} value={q._id}>{q.text} ({q.language})</option>)}</select></label>}
      <div className="q-list">
        {qs.map((q, i) => <article key={i} className="q-editor" onDragOver={e => e.preventDefault()} onDrop={() => drop(i)}>
          <div className="q-editor-head">
            <div className="q-drag" draggable onDragStart={e => { e.dataTransfer.setData('text/plain', String(i)); setDrag(i); }} title="Drag to reorder">
              <IconGrip /><span>Question {i + 1}</span>
            </div>
            <div className="q-editor-tools">
              {i > 0 && <button type="button" className="btn btn-ghost btn-xs" onClick={() => move(i)}>Move up</button>}
              {i < qs.length - 1 && <button type="button" className="btn btn-ghost btn-xs" onClick={() => move(i + 1)}>Move down</button>}
              {qs.length > 1 && <button type="button" className="btn btn-ghost btn-xs btn-danger-text" onClick={() => onRemove(i)}>Remove</button>}
            </div>
          </div>
          <label className="field">
            <span className="field-label">Question</span>
            <input value={q.text} onChange={e => edit(i, 'text', e.target.value)} required placeholder="What do you want to ask?" />
          </label>
          <div className="field-grid">
            <label className="field">
              <span className="field-label">Answer type</span>
              <select value={q.type} onChange={e => onChangeType(i, e.target.value)}>
                {Object.entries(TYPES).filter(([k])=>k!=="xlsform"||q.type==="xlsform").map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
            {hasOptions(q.type) && <label className="field">
              <span className="field-label">{q.type === 'repeat' ? 'Field names (at least 2)' : 'Options'} <span className="field-hint">separated by commas</span></span>
              <input value={q.options} onChange={e => edit(i, 'options', e.target.value)} required placeholder="Yes, No, Not sure" />
            </label>}
            {q.type === 'matrix' && <label className="field">
              <span className="field-label">Statements <span className="field-hint">the options above are the scale</span></span>
              <input value={q.rows || ''} onChange={e => edit(i, 'rows', e.target.value)} required placeholder="Speed, Support, Value" />
            </label>}
          </div>
          <label className="check">
            <input type="checkbox" checked={q.required} onChange={e => edit(i, 'required', e.target.checked)} />
            <span>Required</span>
          </label>
          {q.type==='calculate'&&<label className="field"><span className="field-label">Formula using earlier answers (q1, q2, …)</span><input value={q.formula||''} required placeholder="(q1 + q2) / 2" onChange={e=>edit(i,'formula',e.target.value)}/><span className="field-hint">Arithmetic only: +, −, *, /, %, parentheses. Reordering clears formulas; re-enter before saving.</span></label>}
          <details className="skip-box"><summary>Question translations</summary>{Object.entries(LANGUAGES).map(([lang,label])=>{const t=q.translations?.find(x=>x.lang===lang)||{lang,text:'',hint:'',options:[]};const change=(key,val)=>edit(i,'translations',[...(q.translations||[]).filter(x=>x.lang!==lang),{...t,[key]:val}]);return <details key={lang}><summary>{label}</summary><label className="field">Question text<input value={t.text||''} onChange={e=>change('text',e.target.value)}/></label><label className="field">Hint<input value={t.hint||''} onChange={e=>change('hint',e.target.value)}/></label>{['single','multi','dropdown','ranking','matrix'].includes(q.type)&&<label className="field">Translated choices (comma-separated, same order)<input value={Array.isArray(t.options)?t.options.join(', '):t.options||''} onChange={e=>change('options',e.target.value)}/></label>}</details>;})}</details>
          {['single', 'multi', 'dropdown'].includes(q.type) && <label className="check"><input type="checkbox" checked={Boolean(q.shuffle)} onChange={e => edit(i, 'shuffle', e.target.checked)} /> Randomise answer order</label>}
          <details className="skip-box"><summary>Validation and collection audit</summary><div className="field-grid"><label className="field"><span className="field-label">Interviewer hint</span><input maxLength={500} value={q.hint||''} onChange={e=>edit(i,'hint',e.target.value)}/></label>
          {(constraintTypes[q.type]||[]).map((key,index)=><label className="field" key={key}><span className="field-label">{index===0?'Minimum':'Maximum'} {q.type==='multi'?'choices':q.type==='number'?'value':'characters'}</span><input type="number" step={q.type==='number'?'any':'1'} value={q[key]??''} onChange={e=>edit(i,key,e.target.value)}/></label>)}
          {q.type==="number"&&<label className="check"><input type="checkbox" checked={Boolean(q.integerOnly)} onChange={e=>edit(i,"integerOnly",e.target.checked)}/> Whole numbers only</label>}{["number","calculate","rating","nps"].includes(q.type)&&["qaMin","qaMax"].map((k,j)=><label key={k} className="field"><span className="field-label">Expected {j?"maximum":"minimum"} (QA advisory)</span><input type="number" step="any" value={q[k]??""} onChange={e=>edit(i,k,e.target.value)}/></label>)}<label className="field"><span className="field-label">Minimum time (seconds; flags only)</span><input type="number" min="0" max="3600" value={q.minSeconds??''} onChange={e=>edit(i,'minSeconds',e.target.value)}/></label></div><p className="field-hint">Only configured questions are timed following respondent consent. Timing flags are advisory, not proof of fraud.</p></details>
          {i>0&&<details className="skip-box"><summary>Conditional display</summary><div className="field-grid">
          <label className="field"><span className="field-label">Only show if earlier question</span><select value={q.relevanceSource??''} onChange={e=>edit(i,'relevanceSource',e.target.value)}><option value="">Always show</option>{qs.slice(0,i).map((prior,n)=>!['matrix','ranking','photo','audio','video','file'].includes(prior.type)&&<option key={n} value={n}>{n+1}. {prior.text||'Untitled question'}</option>)}</select></label>
          {q.relevanceSource!=null&&q.relevanceSource!==''&&<><label className="field"><span className="field-label">Comparison</span><select value={q.relevanceOp||'eq'} onChange={e=>edit(i,'relevanceOp',e.target.value)}>{Object.entries(relevanceOperators).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><label className="field"><span className="field-label">Comparison value</span><input maxLength={200} value={q.relevanceValue||''} onChange={e=>edit(i,'relevanceValue',e.target.value)}/></label></>}
          </div><p className="field-hint">Reordering or removing questions resets conditional display and skip rules. Hidden questions are not submitted.</p></details>}
          {canSkip(q.type) && i < qs.length - 1 && <div className="skip-box">
            <p className="field-label">Skip logic</p>
            <div className="field-grid">
              <label className="field">
                <span className="field-hint">If the answer is exactly</span>
                <input value={q.skipIf} onChange={e => edit(i, 'skipIf', e.target.value)} />
              </label>
              <label className="field">
                <span className="field-hint">Then go to</span>
                <select value={q.skipTo} onChange={e => edit(i, 'skipTo', e.target.value)}>
                  <option value="">Next question</option>
                  {qs.map((_, n) => n > i + 1 && <option key={n} value={n + 1}>Question {n + 1}</option>)}
                  <option value="0">End of survey</option>
                </select>
              </label>
            </div>
          </div>}
        </article>)}
      </div>
      {!builder.hideMetadata&&<div className="builder-meta">
        <label className="field">
          <span className="field-label">Closes on <span className="field-hint">(optional)</span></span>
          <input type="datetime-local" value={closesAt} onChange={e => setCloses(e.target.value)} />
        </label>
        <label className="field">
          <span className="field-label">Response limit <span className="field-hint">(optional)</span></span>
          <input type="number" min="1" value={limit} onChange={e => setLimit(e.target.value)} />
        </label>
      </div>}
      {preview && <Preview title={title} questions={previewQuestions} />}
      <div className="builder-actions">
        <div className="builder-actions-left">
          <button type="button" className="btn btn-outline" onClick={onAdd}>Add question</button>
          <button type="button" className="btn btn-outline" aria-expanded={preview} onClick={() => setPreview(!preview)}>{preview ? 'Hide preview' : 'Preview'}</button>
        </div>
        <button className="btn" disabled={builder.saving}>{builder.saving?'Saving…':builder.submitLabel||(editing ? 'Save changes' : 'Publish survey')}</button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  </section>;
}
