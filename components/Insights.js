import { useState } from 'react';
import { api } from '../lib/api';
import { choices } from '../lib/logic';

export default function Insights({ id, survey, rows }) {
  const [picked, setPicked] = useState([]), [r, setR] = useState(['', '', '', '']), [q, setQ] = useState(''), [msg, setMsg] = useState('');
  const day = x => String(x.createdAt).slice(0, 10);
  const period = n => rows.filter(x => r[n] && r[n + 1] && day(x) >= r[n] && day(x) <= r[n + 1]);
  const query = `q=${picked.join(',')}&from=${r[0]}&to=${r[1]}`;
  const dates = n => ['From', 'To'].map((t, k) => <label key={t}>{n ? 'Second period ' : 'First period '}{t.toLowerCase()} <input type="date" value={r[n + k]} onChange={e => setR(r.map((v, j) => j === n + k ? e.target.value : v))} /></label>);
  const share = (list, k) => list.length ? Math.round(list.filter(x => [].concat(x.values[q]).map(String).includes(String(k))).length / list.length * 100) + '%' : 'n/a';
  return <details className="card"><summary>Report builder, comparison and sharing</summary>
    <h3>Custom report</h3>
    <p>Tick questions (none means all). The first period below sets the date range.</p>
    {survey.questions.map((x, i) => <label key={i} style={{ display: 'block' }}><input type="checkbox" onChange={e => setPicked(e.target.checked ? [...picked, i] : picked.filter(n => n !== i))} /> {x.text}</label>)}
    {dates(0)}
    <p>{['pptx', 'xlsx', 'csv'].map(f => <a key={f} style={{ marginRight: 12 }} href={`/api/export/${id}?format=${f}&${query}`}>Download {f.toUpperCase()}</a>)}</p>
    <h3>Compare periods</h3>
    {dates(2)}
    <label>Question <select value={q} onChange={e => setQ(e.target.value)}><option value="">Choose one</option>
      {survey.questions.map((x, i) => ['single', 'multi', 'dropdown', 'rating', 'nps', 'yesno'].includes(x.type) && <option key={i} value={i}>{x.text}</option>)}</select></label>
    {q !== '' && <table><thead><tr><th>Answer</th><th>First ({period(0).length})</th><th>Second ({period(2).length})</th></tr></thead>
      <tbody>{choices(survey.questions[q]).map(k => <tr key={k}><td>{k}</td><td>{share(period(0), k)}</td><td>{share(period(2), k)}</td></tr>)}</tbody></table>}
    <h3>Share this report</h3>
    <form onSubmit={e => { e.preventDefault(); api('share-report/' + id, { email: e.target.email.value }).then(d => setMsg(d.message)).catch(x => setMsg(x.message)); }}>
      <label>Colleague’s account email <input name="email" type="email" required /></label><button className="btn btn-sm">Send link</button>
    </form><p role="status">{msg}</p>
  </details>;
}
