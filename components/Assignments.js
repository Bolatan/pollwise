import { useEffect, useState } from 'react';
import { api } from '../lib/api';

const label = u => u.name ? `${u.name} (${u.email})` : u.email;

export default function Assignments() {
  const [data, setData] = useState(null), [message, setMessage] = useState('');
  const load = () => api('assignments').then(setData).catch(e => setMessage(e.message));
  useEffect(() => { load(); }, []);
  const save = async (path, body, method) => {
    setMessage('');
    try { await api(path, body, method); setMessage('Saved'); await load(); } catch (e) { setMessage(e.message); }
  };
  if (!data) return <p>{message || 'Loading assignments…'}</p>;
  const boxes = (name, items, chosen = [], text) => <fieldset><legend>{name === 'companies' ? 'Companies' : 'Field agents'}</legend>
    {!items.length && <p>None yet.</p>}
    {items.map(i => <label key={i._id} style={{ display: 'block' }}><input type="checkbox" name={name} value={i._id} defaultChecked={chosen.includes(i._id)} /> {text(i)}</label>)}
  </fieldset>;
  return <section className="section-block">
    <h2>Companies and assignments</h2>
    <p role="status">{message}</p>
    <form className="card" onSubmit={e => { e.preventDefault(); const f = e.target; save('companies', { name: f.company.value }).then(() => f.reset()); }}>
      <label className="field"><span className="field-label">New company</span><input name="company" required maxLength="120" /></label>
      <button className="btn btn-sm">Add company</button>
    </form>
    <div className="card">
      <h3>Client staff</h3>
      {data.clients.map(c => <label className="field" key={c._id}><span className="field-label">{label(c)}</span>
        <select value={c.company || ''} onChange={e => save(`clients/${c._id}/company`, { company: e.target.value }, 'PATCH')}>
          <option value="">No company (sees nothing)</option>
          {data.companies.map(x => <option key={x._id} value={x._id}>{x.name}</option>)}
        </select></label>)}
    </div>
    {data.surveys.map(s => <form className="card" key={s._id} onSubmit={e => { e.preventDefault(); const f = new FormData(e.target); save('assignments/' + s._id, { companies: f.getAll('companies'), agents: f.getAll('agents') }, 'PATCH'); }}>
      <h3>{s.title}</h3>
      {boxes('companies', data.companies, s.companies, c => c.name)}
      {boxes('agents', data.agents, s.agents, label)}
      <button className="btn btn-sm">Save assignment</button>
    </form>)}
  </section>;
}
