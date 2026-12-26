import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '../lib/api';

export default function Profile() {
  const [d, setD] = useState(), [msg, setMsg] = useState('');
  const load = () => api('profile').then(setD).catch(e => setMsg(e.message));
  useEffect(() => { load(); }, []);
  const send = (path, method, after) => async e => {
    e.preventDefault(); const form = e.target;
    try { await api(path, Object.fromEntries(new FormData(form)), method); setMsg('Saved'); after ? after() : load(); } catch (x) { setMsg(x.message); }
  };
  if (!d) return <div className="page page-narrow"><p>{msg || 'Loading…'}</p></div>;
  return <div className="page page-narrow">
    <Link className="back-link" href="/">← Workspace</Link><h1>Your profile</h1><p role="status">{msg}</p>
    <form className="card" onSubmit={send('profile', 'PATCH')}>
      <p>{d.email} · {d.role}{d.company && ` · ${d.company}`}{d.username && ` · ${d.username}`}</p>
      <label className="field">Name<input name="name" defaultValue={d.name} /></label><button className="btn btn-sm">Save</button>
    </form>
    <form className="card" onSubmit={send('profile/password', 'POST', () => location.assign('/'))}><h3>Change password</h3>
      <label className="field">Current password<input name="current" type="password" required /></label>
      <label className="field">New password<input name="password" type="password" minLength="8" required /></label>
      <button className="btn btn-sm">Change and sign in again</button>
    </form>
    {d.teams.map(t => <div className="card" key={t._id}><h3>{t.name}{t.lead && ' (you lead)'}</h3>
      {t.invited && <p>You are invited. {[true, false].map(accept => <button key={String(accept)} type="button" className="btn btn-sm" style={{ marginRight: 8 }} onClick={() => api('answer-invite/' + t._id, { accept }).then(load).catch(x => setMsg(x.message))}>{accept ? 'Accept' : 'Decline'}</button>)}</p>}
      <ul>{t.members.map(m => <li key={m}>{m}</li>)}</ul>
      {t.lead && !t.invited && <form onSubmit={send('invite-team/' + t._id)}><input name="email" type="email" required placeholder="Field agent email" /><button className="btn btn-sm">Invite</button></form>}
    </div>)}
    <p><Link href="/security">Two-step verification and security</Link></p>
  </div>;
}
