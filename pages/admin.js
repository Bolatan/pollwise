import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '../lib/api';
import AdminUsers from '../components/AdminUsers';
import Ops from '../components/Ops';
import Tools from '../components/Tools';
import Assignments from '../components/Assignments';

export default function Admin() {
  const [list, setList] = useState(null), [me, setMe] = useState(null), [error, setError] = useState('');
  const load = () => api('admin').then(setList).catch(e => setError(e.message));
  useEffect(() => {
    api('me').then(setMe).catch(e => setError(e.message));
    load();
  }, []);
  const toggle = s => api('admin/' + s._id, { suspended: !s.suspended }).then(load).catch(e => setError(e.message));
  const staff = Boolean(me) && (me.isSuperAdmin || me.role === 'admin');
  return <div className="page page-narrow">
    <Link className="back-link" href="/">← Survey workspace</Link>
    <header className="page-head">
      <div>
        <p className="eyebrow">{me?.isSuperAdmin ? 'Super admin' : 'Admin'} · {me?.email || 'Operations'}</p>
        <h1>Accounts &amp; moderation</h1>
        <p className="lead">Provision accounts for admins, field agents and corporate clients, then review any survey that has been reported.</p>
      </div>
    </header>
    {error && <p className="error" role="alert">{error}</p>}
    {staff && <AdminUsers actor={me} />}
    {staff && <Assignments />}
    {staff && <Tools />}
    {staff && <Ops />}
    <section className="section-block" aria-labelledby="reported-title">
      <div className="section-head">
        <div>
          <p className="eyebrow">Moderation</p>
          <h2 id="reported-title">Reported surveys</h2>
        </div>
      </div>
      {!list ? <p className="result-empty">Loading reported surveys…</p> : list.length === 0 ? <div className="empty-state">
        <h3>Nothing reported</h3>
        <p>Surveys that get reported or suspended will show up here.</p>
      </div> : <div>
        {list.map(s => <section key={s._id} className="card">
          <div className="card-head">
            <div>
              <h2>{s.title}</h2>
              <p className="card-sub">{s.reports || 0} reports{s.suspended ? ' · suspended' : ''}</p>
            </div>
            <button type="button" className={s.suspended ? 'btn btn-sm' : 'btn btn-outline btn-sm btn-danger-text'} onClick={() => toggle(s)}>{s.suspended ? 'Restore' : 'Suspend'}</button>
          </div>
          <ul className="result-answers">{s.questions.map(q => <li key={q._id}>{q.text}</li>)}</ul>
        </section>)}
      </div>}
    </section>
  </div>;
}
