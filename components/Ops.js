import { useEffect, useState } from 'react';
import { api } from '../lib/api';
export default function Ops() {
  const [d, setD] = useState(), [msg, setMsg] = useState('');
  const load = () => api('ops').then(setD).catch(e => setMsg(e.message));
  useEffect(() => { load(); }, []);
  if (!d) return <p>{msg || 'Loading…'}</p>;
  const send = (path, body, method) => api(path, body, method).then(() => { setMsg('Saved'); load(); }).catch(e => setMsg(e.message));
  const form = (path, method) => e => { e.preventDefault(); const f = new FormData(e.target); send(typeof path === 'function' ? path(f) : path, { ...Object.fromEntries(f), members: f.getAll('members') }, method); };
  const options = (list, text) => list.map(x => <option key={x._id} value={x._id}>{text(x)}</option>);
  return <section className="section-block"><h2>Teams, usernames and system</h2><p role="status">{msg}</p>
    <form className="card" onSubmit={form('teams-field')}><h3>Create or update a field team</h3>
      <label className="field">Team name<input name="name" required /></label>
      {d.users.filter(u => u.role === 'field-agent').map(u => <label key={u._id} style={{ display: 'block' }}><input type="checkbox" name="members" value={u._id} /> {u.email}</label>)}
      <button className="btn btn-sm">Save team</button></form>
    <form className="card" onSubmit={form(f => `teams-field/${f.get('team')}/assign`)}><h3>Assign a team to a survey</h3>
      <select name="team" required>{options(d.teams, t => `${t.name} (${t.members.length})`)}</select><select name="survey" required>{options(d.surveys, s => s.title)}</select>
      <button className="btn btn-sm">Assign</button></form>
    <form className="card" onSubmit={form('ops/username', 'PATCH')}><h3>Set a username</h3>
      <select name="user" required>{options(d.users, u => u.username ? `${u.email} (${u.username})` : u.email)}</select>
      <input name="username" required placeholder="username" /><button className="btn btn-sm">Save</button></form>
    <label className="card">Agency logo<input type="file" accept="image/png,image/jpeg" onChange={e => { const r = new FileReader(); r.onload = () => send('ops/agency-logo', { logo: r.result }, 'PATCH'); if (e.target.files[0]) r.readAsDataURL(e.target.files[0]); }} /></label>
    <div className="card"><h3>System monitoring</h3>
      <ul>{Object.entries(d.health).map(([k, v]) => <li key={k}>{k}: {v}</li>)}</ul>
      <h3>Recent server errors</h3>{!d.errors.length && <p>None recorded.</p>}
      <ul>{d.errors.map(x => <li key={x._id}>{new Date(x.createdAt).toLocaleString()}: {x.path}, {x.message}</li>)}</ul></div>
  </section>;
}
