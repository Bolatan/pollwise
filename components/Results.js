import { useState } from 'react';
import { choices, TYPES } from '../lib/logic';

const open = t => ['text', 'long', 'date'].includes(t);
const simple = q => !open(q.type) && !['matrix', 'ranking'].includes(q.type);
const has = (v, k) => [].concat(v).map(String).includes(k);

export default function Results({ survey, rows: allRows }) {
  const [at, setAt] = useState(''), [is, setIs] = useState(''), [a, setA] = useState(''), [b, setB] = useState('');
  const picks = survey.questions.map((q, i) => ({ q, i })).filter(x => simple(x.q));
  const rows = at !== '' && is !== '' ? allRows.filter(r => has(r.values[at], is)) : allRows;
  const select = (label, value, onChange, options) => <label>{label}<select value={value} onChange={e => onChange(e.target.value)}>
    <option value="">None</option>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>;
  const questions = picks.map(x => [x.i, x.q.text]);
  return <>
    <p>{rows.length} of {allRows.length} responses</p>
    {select('Filter by question', at, v => { setAt(v); setIs(''); }, questions)}
    {at !== '' && select('where the answer is', is, setIs, choices(survey.questions[at]).map(c => [String(c), c]))}
    {select('Cross-tab rows', a, setA, questions)}
    {select('Cross-tab columns', b, setB, questions)}
    {a !== '' && b !== '' && <div style={{ overflowX: 'auto' }}><table>
      <thead><tr><th />{choices(survey.questions[b]).map(c => <th key={c}>{c}</th>)}</tr></thead>
      <tbody>{choices(survey.questions[a]).map(r => <tr key={r}><th>{r}</th>{choices(survey.questions[b]).map(c =>
        <td key={c}>{rows.filter(x => has(x.values[a], String(r)) && has(x.values[b], String(c))).length}</td>)}</tr>)}</tbody>
    </table></div>}
    {survey.questions.map((q, i) => {
      const raw = rows.map(r => r.values[i]);
      const all = raw.flat().filter(v => v !== '' && v != null);
      const bar = (label, n) => <label key={label}>{label}: {n}<meter min="0" max={rows.length || 1} value={n} /></label>;
      let body;
      if (open(q.type)) body = <ul>{all.map((v, n) => <li key={n}>{v}</li>)}</ul>;
      else if (q.type === 'matrix') body = q.rows.map((row, r) => <div key={row}><h4>{row}</h4>{q.options.map(o => bar(o, raw.filter(v => v?.[r] === o).length))}</div>);
      else if (q.type === 'ranking') body = <ul>{q.options.map(o => {
        const places = raw.map(v => Array.isArray(v) ? v.indexOf(o) + 1 : 0).filter(Boolean);
        return <li key={o}>{o}: average position {places.length ? (places.reduce((x, y) => x + y, 0) / places.length).toFixed(1) : 'none yet'}</li>;
      })}</ul>;
      else body = choices(q).map(k => bar(k, all.filter(v => v === k).length));
      return <section key={i}><h3>{q.text} <small>({TYPES[q.type]})</small></h3>{body}</section>;
    })}
  </>;
}
