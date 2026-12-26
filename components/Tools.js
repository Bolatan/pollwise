import { useEffect, useState } from 'react';
import { api } from '../lib/api';
export default function Tools({ show }) {
  const [d, setD] = useState(), [msg, setMsg] = useState(''), [projects, setProjects] = useState(null);
  useEffect(() => { api('projects').then(setProjects).catch(e => setMsg(e.message)); }, []);
  const load = () => api('tools').then(setD).catch(e => setMsg(e.message));
  useEffect(() => { load(); }, []);
  const save = (path, body) => api(path, body, 'PATCH').then(() => { setMsg('Saved'); load(); }).catch(e => setMsg(e.message));
  if (!d || !projects) return <p>{msg || 'Loading…'}</p>;
  return <section className="section-block"><p role="status">{msg}</p>
    {show === 'reports' && <>{d.surveys.map(s => <form className="card" key={s._id} onSubmit={e => { e.preventDefault(); save('tools/survey/' + s._id, Object.fromEntries(new FormData(e.target))); }}>
      <h3>{s.title}</h3>
      <label className="field">Project<select name="project" defaultValue={s.project || ''}><option value="">None</option>{projects.map(p => <option key={p._id}>{p.name}</option>)}</select></label>
      <button type="button" className="btn btn-outline btn-sm" onClick={() => api('send-report/' + s._id, {}).then(d => setMsg(`Report sent to ${d.sent} client(s)`)).catch(e => setMsg(e.message))}>Send report now</button>
      <label className="field">Email client staff the Excel report<select name="schedule" defaultValue={s.schedule || ''}><option value="">Never</option><option value="daily">Daily</option><option value="weekly">Weekly (Monday)</option><option value="monthly">Monthly (1st)</option></select></label>
      <button className="btn btn-sm">Save</button>
    </form>)}
    {d.companies.map(c => <label className="card" key={c._id}>Logo for {c.name}<input type="file" accept="image/png,image/jpeg" onChange={e => { const r = new FileReader(); r.onload = () => save('tools/company/' + c._id, { logo: r.result }); if (e.target.files[0]) r.readAsDataURL(e.target.files[0]); }} /></label>)}
</>}
    {show === 'audit' && <><h2>Audit log (latest 100)</h2>
    <ul>{d.audit.map(a => <li key={a._id}>{new Date(a.createdAt).toLocaleString()}: {a.user}, {a.action}</li>)}</ul></>}
  </section>;
}
