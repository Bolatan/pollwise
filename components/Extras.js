import { useEffect, useState } from 'react';
import { api } from '../lib/api';

export default function Extras({ show }) {
  const [list, setList] = useState([]), [msg, setMsg] = useState('');
  const load = () => api(show === 'projects' ? 'projects' : 'ops').then(d => setList(d.teams || d)).catch(e => setMsg(e.message));
  useEffect(() => { if (show !== 'site') load(); }, [show]);
  const send = (path, method) => e => {
    e.preventDefault(); const f = e.target;
    api(path || 'invite-team/' + f.team.value, Object.fromEntries(new FormData(f)), method).then(() => { setMsg('Saved'); f.reset(); if (show !== 'site') load(); }).catch(x => setMsg(x.message));
  };
  return <>
    <p role="status">{msg}</p>
    {show === 'site' && <form className="card" onSubmit={send('brand', 'PATCH')}><h3>Platform settings</h3><label className="field">Site name<input name="name" maxLength="40" placeholder="fieldpulse" /></label><button className="btn btn-sm">Save</button></form>}
    {show === 'projects' && <><form className="card" onSubmit={send('projects')}><h3>New project</h3><input name="name" required placeholder="Project name" /><input name="description" placeholder="Description" /><button className="btn btn-sm">Add project</button></form>
      {list.map(p => <div className="card" key={p._id}><h3>{p.name}</h3><p>{p.description}</p><button type="button" className="btn btn-outline btn-sm" onClick={() => confirm('Delete project?') && api('projects/' + p._id, null, 'DELETE').then(load)}>Delete</button></div>)}</>}
    {show === 'invite' && <form className="card" onSubmit={send()}><h3>Invite an agent to a team</h3>
      <select name="team" required>{list.map(t => <option key={t._id} value={t._id}>{t.name}</option>)}</select>
      <input name="email" type="email" required placeholder="Field agent email" />
      <label><input type="checkbox" name="lead" /> Make team lead</label> <button className="btn btn-sm">Invite</button></form>}
  </>;
}
