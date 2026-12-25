import { useEffect, useState } from 'react';
import { api } from '../lib/api';
export default function Admin() {
  const [list, setList] = useState([]), [error, setError] = useState('');
  const load = () => api('admin').then(setList).catch(e => setError(e.message));
  useEffect(() => { load(); }, []);
  return <><h1>Reported surveys</h1><p>{error}</p>
    {list.map(s => <section key={s._id}>
      <h3>{s.title}</h3><p>{s.reports || 0} reports</p>
      <ul>{s.questions.map(q => <li key={q._id}>{q.text}</li>)}</ul>
      <button onClick={() => api('admin/' + s._id, { suspended: !s.suspended }).then(load).catch(e => setError(e.message))}>{s.suspended ? 'Restore' : 'Suspend'}</button>
    </section>)}</>;
}
