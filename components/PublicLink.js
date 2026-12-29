import { useEffect, useState } from 'react';
import { api } from '../lib/api';

export default function PublicLink({ id }) {
  const [on, setOn] = useState(null), [error, setError] = useState('');
  useEffect(() => { if (id) api(`public-link/${id}`).then(d => setOn(d.enabled)).catch(() => {}); }, [id]);
  if (on === null) return null;
  const toggle = async () => {
    setError('');
    try {
      const res = await fetch(`/api/public-link/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled: !on }) });
      const d = await res.json();
      if (!res.ok) throw Error(d.error);
      setOn(d.enabled);
    } catch (e) { setError(e.message); }
  };
  return <section aria-labelledby="public-title">
    <h2 id="public-title">Public survey link</h2>
    <p>Anyone with this link can answer without signing in.</p>
    {on && <p><a href={`/p/${id}`} target="_blank" rel="noreferrer">{`${location.origin}/p/${id}`}</a></p>}
    <button type="button" className="btn btn-outline btn-sm" onClick={toggle}>{on ? 'Turn off link' : 'Turn on link'}</button>
    {error && <p role="alert">{error}</p>}
  </section>;
}
