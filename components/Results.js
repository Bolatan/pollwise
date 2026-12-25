import { useState } from 'react';
import { choices, TYPES } from '../lib/logic';

const open = t => ['text', 'long', 'date'].includes(t);
const simple = q => !open(q.type) && !['matrix', 'ranking'].includes(q.type);
const has = (v, k) => [].concat(v).map(String).includes(k);

export default function Results({ survey, rows: allRows }) {
  const [at, setAt] = useState(''), [is, setIs] = useState(''), [a, setA] = useState(''), [b, setB] = useState('');
  const picks = survey.questions.map((q, i) => ({ q, i })).filter(x => simple(x.q));
  const rows = at !== '' && is !== '' ? allRows.filter(r => has(r.values[at], is)) : allRows;
  const select = (label, value, onChange, options) => <label className="field results-field">
    <span className="field-label">{label}</span>
    <select value={value} onChange={e => onChange(e.target.value)}>
      <option value="">None</option>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
    </select>
  </label>;
  const questions = picks.map(x => [x.i, x.q.text]);
  const bar = (label, n) => {
    const pct = rows.length ? Math.round(n / rows.length * 100) : 0;
    return <div className="result-bar" key={label}>
      <div className="result-bar-head"><span>{label}</span><span className="result-bar-value">{n} · {pct}%</span></div>
      <div className="result-bar-track" aria-hidden="true"><span style={{ width: pct + '%' }} /></div>
    </div>;
  };
  return <div className="results">
    <div className="card results-toolbar no-print">
      <p className="results-count"><strong>{rows.length}</strong> of {allRows.length} responses</p>
      <div className="results-controls">
        {select('Filter by question', at, v => { setAt(v); setIs(''); }, questions)}
        {at !== '' && select('Where the answer is', is, setIs, choices(survey.questions[at]).map(c => [String(c), String(c)]))}
        {select('Cross-tab rows', a, setA, questions)}
        {select('Cross-tab columns', b, setB, questions)}
      </div>
    </div>
    {a !== '' && b !== '' && <div className="card table-card">
      <h3 className="result-q">Cross-tab</h3>
      <div className="table-wrap"><table className="data-table">
        <thead><tr><th />{choices(survey.questions[b]).map(c => <th key={c}>{c}</th>)}</tr></thead>
        <tbody>{choices(survey.questions[a]).map(r => <tr key={r}><th>{r}</th>{choices(survey.questions[b]).map(c =>
          <td key={c}>{rows.filter(x => has(x.values[a], String(r)) && has(x.values[b], String(c))).length}</td>)}</tr>)}</tbody>
      </table></div>
    </div>}
    <div className="results-grid">
      {survey.questions.map((q, i) => {
        const raw = rows.map(r => r.values[i]);
        const all = raw.flat().filter(v => v !== '' && v != null);
        let body;
        if (open(q.type)) body = all.length ? <ul className="result-answers">{all.map((v, n) => <li key={n}>{v}</li>)}</ul> : <p className="result-empty">No answers yet.</p>;
        else if (q.type === 'matrix') body = q.rows.map((row, r) => <div className="result-matrix-row" key={row}><h4>{row}</h4>{q.options.map(o => bar(o, raw.filter(v => v?.[r] === o).length))}</div>);
        else if (q.type === 'ranking') body = <>
          <p className="tf-hint">Average position (1 is best)</p>
          <ul className="result-rank">{q.options.map(o => {
            const places = raw.map(v => Array.isArray(v) ? v.indexOf(o) + 1 : 0).filter(Boolean);
            return <li key={o}><span>{o}</span><strong>{places.length ? (places.reduce((x, y) => x + y, 0) / places.length).toFixed(1) : 'none yet'}</strong></li>;
          })}</ul>
        </>;
        else body = choices(q).map(k => bar(String(k), all.filter(v => v === k).length));
        return <article className="card result-card" key={i}>
          <h3 className="result-q">{q.text} <small>{TYPES[q.type]}</small></h3>
          {body}
        </article>;
      })}
    </div>
  </div>;
}
