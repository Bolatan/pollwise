import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '../lib/api';

export default function Admin() {
  const [list, setList] = useState([]), [error, setError] = useState('');
  const load = () => api('admin').then(setList).catch(e => setError(e.message));
  useEffect(() => { load(); }, []);
  return <div className="page page-narrow">
    <Link className="back-link" href="/">← All surveys</Link>
    <header className="page-head">
      <div>
        <p className="eyebrow">Moderation</p>
        <h1>Reported surveys</h1>
        <p className="lead">Review surveys that people flagged, then suspend or restore them.</p>
      </div>
    </header>
    {error && <p className="error" role="alert">{error}</p>}
    <div className="stack mt-md">
      {list.map(s => <section key={s._id} className="card">
        <div className="card-head">
          <div>
            <h2>{s.title}</h2>
            <p className="card-sub">{s.reports || 0} reports</p>
          </div>
          <button type="button" className={s.suspended ? 'btn btn-sm' : 'btn btn-outline btn-sm btn-danger-text'} onClick={() => api('admin/' + s._id, { suspended: !s.suspended }).then(load).catch(e => setError(e.message))}>{s.suspended ? 'Restore' : 'Suspend'}</button>
        </div>
        <ul className="result-answers">{s.questions.map(q => <li key={q._id}>{q.text}</li>)}</ul>
      </section>)}
      {!list.length && !error && <div className="empty-state">
        <h3>Nothing reported</h3>
        <p>Surveys that get reported will show up here.</p>
      </div>}
    </div>
  </div>;
}
