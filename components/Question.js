import StructuredForm from './StructuredForm';
import Signature from './Signature';
import Barcode from './Barcode';
import {translated} from '../lib/translations';
import Capture from './Capture';
import Repeat from './Repeat';
import { choices, displayOptions } from '../lib/logic';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const letterAt = i => LETTERS[i] || String(i + 1);

export default function Question({ q, name, value, onChange, autoFocus, language="en" }) {
  const labels=translated(q,language);
  const req = q.required, list = Array.isArray(value) ? value : [];
  let body;
  if(q.type==='xlsform')body=<StructuredForm source={q.xls} name={name} value={value} onChange={onChange}/>;
  else if(q.type==='calculate')body=<output className="tf-input">{value||'Waiting for numeric answers'}</output>;
  else if(q.type==='barcode')body=<Barcode value={value} onChange={onChange}/>;
  else if (q.type === 'repeat') body = <Repeat fields={q.options} value={value} onChange={onChange} />;
  else if (q.type === 'long') body = <textarea className="tf-input tf-textarea" aria-label={q.text} aria-required={req || undefined} maxLength="2000" autoFocus={autoFocus} value={value || ''} onChange={e => onChange(e.target.value)} />;
  else if (['text', 'date'].includes(q.type)) body = <input className="tf-input" type={q.type} aria-label={q.text} aria-required={req || undefined} maxLength={q.type === 'text' ? '2000' : undefined} autoFocus={autoFocus} value={value || ''} onChange={e => onChange(e.target.value)} />;
  else if (q.type === 'dropdown') body = <select className="tf-input tf-select" aria-label={q.text} aria-required={req || undefined} autoFocus={autoFocus} value={value || ''} onChange={e => onChange(e.target.value)}>
    <option value="">Choose one…</option>{displayOptions(q).map(o => <option key={o} value={o}>{labels.option(o)}</option>)}
  </select>;
  else if (q.type === 'matrix') body = <div className="tf-matrix">{q.rows.map((row, r) => <label className="tf-matrix-row" key={row}>
    <span>{row}</span>
    <select aria-label={row} aria-required={req || undefined} value={list[r] || ''} onChange={e => onChange(q.rows.map((_, n) => n === r ? e.target.value : list[n] || ''))}>
      <option value="">Choose one…</option>{q.options.map(o => <option key={o} value={o}>{labels.option(o)}</option>)}
    </select>
  </label>)}</div>;
  else if (q.type === 'ranking') body = <div className="tf-ranking">
    <p className="tf-hint">Select the options in order, favourite first.</p>
    {list.length > 0 && <ol className="tf-ranking-picked">{list.map((o, n) => <li key={o}><span className="tf-rank-num">{n + 1}</span>{labels.option(o)}</li>)}</ol>}
    <div className="tf-options">
      {q.options.filter(o => !list.includes(o)).map((o, n) => <button type="button" className="tf-option" key={o} onClick={() => onChange([...list, o])}>
        <span className="tf-key">{letterAt(n)}</span>{labels.option(o)}
      </button>)}
    </div>
    {list.length > 0 && <button type="button" className="tf-link" onClick={() => onChange([])}>Start again</button>}
  </div>;
  else if (['email', 'number'].includes(q.type)) body = <input className="tf-input" type={q.type} aria-label={q.text} autoFocus={autoFocus} value={value ?? ''} onChange={e => onChange(e.target.value)} />;
  else if(q.type==='signature')body=<Signature value={value} onChange={onChange}/>;
  else if (['photo', 'audio', 'video', 'file'].includes(q.type)) body = <Capture type={q.type} value={value} onChange={onChange} />;
  else if (q.type === 'rating' || q.type === 'nps') body = <div className={`tf-options ${q.type === 'rating' ? 'tf-options-scale' : 'tf-options-nps'}`} role="radiogroup" aria-label={q.text}>
    {choices(q).map(o => <label className={`tf-scale ${value === o ? 'is-checked' : ''}`} key={o}>
      <input type="radio" name={name} checked={value === o} onChange={() => onChange(o)} aria-label={q.type === 'nps' ? `${o} out of 10` : `${o} out of 5`} />
      <span>{labels.option(o)}</span>
    </label>)}
  </div>;
  else body = <div className="tf-options" role={q.type === 'single' ? 'radiogroup' : 'group'} aria-label={q.text}>
    {displayOptions(q).map((o, n) => {
      const multi = q.type === 'multi';
      const checked = multi ? list.includes(o) : value === o;
      return <label className={`tf-option ${checked ? 'is-checked' : ''}`} key={o}>
        <input className="tf-choice-input" name={name} type={multi ? 'checkbox' : 'radio'} checked={checked}
          onChange={e => onChange(multi ? (e.target.checked ? [...list, o] : list.filter(x => x !== o)) : o)} />
        <span className="tf-key">{multi ? (checked ? '✓' : '') : letterAt(n)}</span>
        <span>{labels.option(o)}</span>
      </label>;
    })}
  </div>;
  return <fieldset className="tf-question">
    <legend className="tf-question-text">{labels.text}{req && <span className="tf-required" aria-hidden="true">*</span>}</legend>
    {labels.hint&&<p className="tf-hint">{labels.hint}</p>}
    {body}
  </fieldset>;
}
