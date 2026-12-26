import { useEffect, useState } from 'react';
import { api } from '../lib/api';

export default function Companies() {
  const [d, setD] = useState(), [msg, setMsg] = useState('');
  const load = () => api('assignments').then(setD).catch(e => setMsg(e.message));
  useEffect(() => { load(); }, []);
  const send = (path, body, method) => api(path, body, method).then(() => { setMsg('Saved'); return load(); }).catch(e => setMsg(e.message));
  if (!d) return <p>{msg || 'Loading…'}</p>;
  const staffSelect = c => <label className="field" key={c._id}>{c.name || c.email} ({c.email})
    <select value={c.company || ''} onChange={e => e.target.value && send(`clients/${c._id}/company`, { company: e.target.value }, 'PATCH')}>
      <option value="" disabled>Choose a company</option>{d.companies.map(x => <option key={x._id} value={x._id}>{x.name}</option>)}
    </select></label>;
  const loose = d.clients.filter(c => !c.company);
  return <>
    <p role="status">{msg}</p>
    <form className="card" onSubmit={e => { e.preventDefault(); const f = e.target; send('companies', { name: f.company.value }).then(() => f.reset()); }}>
      <h3>Add a company</h3><input name="company" required maxLength="120" placeholder="Company name" /><button className="btn btn-sm">Add</button>
    </form>
    {loose.length > 0 && <div className="card"><h3>Clients without a company</h3>{loose.map(staffSelect)}</div>}
    {d.companies.map(c => <div className="card" key={c._id}>
      <form onSubmit={e => { e.preventDefault(); send('companies/' + c._id, { name: e.target.company.value }, 'PATCH'); }}>
        <input name="company" defaultValue={c.name} required aria-label="Company name" />
        <button className="btn btn-sm">Rename</button>{' '}
        <button type="button" className="btn btn-outline btn-sm" onClick={() => confirm(`Delete ${c.name}?`) && send('companies/' + c._id, null, 'DELETE')}>Delete</button>
      </form>
      <details><summary>Staff ({d.clients.filter(u => u.company === c._id).length})</summary>{d.clients.filter(u => u.company === c._id).map(staffSelect)}</details>
    </div>)}
  </>;
}
