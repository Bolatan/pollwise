import { choices } from '../lib/logic';

export default function Question({ q, name, value, onChange }) {
  const req = q.required, list = Array.isArray(value) ? value : [];
  let body;
  if (q.type === 'long') body = <textarea aria-label={q.text} required={req} maxLength="2000" value={value || ''} onChange={e => onChange(e.target.value)} />;
  else if (['text', 'date'].includes(q.type)) body = <input type={q.type} aria-label={q.text} required={req} maxLength="2000" value={value || ''} onChange={e => onChange(e.target.value)} />;
  else if (q.type === 'dropdown') body = <select aria-label={q.text} required={req} value={value || ''} onChange={e => onChange(e.target.value)}>
    <option value="">Choose one</option>{q.options.map(o => <option key={o}>{o}</option>)}</select>;
  else if (q.type === 'matrix') body = q.rows.map((row, r) => <label key={row}>{row}
    <select required={req} value={list[r] || ''} onChange={e => onChange(q.rows.map((_, n) => n === r ? e.target.value : list[n] || ''))}>
      <option value="">Choose one</option>{q.options.map(o => <option key={o}>{o}</option>)}
    </select></label>);
  else if (q.type === 'ranking') body = <>
    <p>Select the options in order, favourite first.</p>
    <ol>{list.map(o => <li key={o}>{o}</li>)}</ol>
    {q.options.filter(o => !list.includes(o)).map(o => <button type="button" className="quiet" key={o} onClick={() => onChange([...list, o])}>{o}</button>)}
    {list.length > 0 && <button type="button" className="quiet" onClick={() => onChange([])}>Start again</button>}
  </>;
  else body = choices(q).map(o => <label className="row" key={o}>
    <input name={name} type={q.type === 'multi' ? 'checkbox' : 'radio'} required={req && q.type !== 'multi'}
      checked={q.type === 'multi' ? list.includes(o) : value === o}
      onChange={e => onChange(q.type !== 'multi' ? o : e.target.checked ? [...list, o] : list.filter(x => x !== o))} />{o}
  </label>);
  return <fieldset><legend>{q.text}{req && ' (required)'}</legend>{body}</fieldset>;
}
