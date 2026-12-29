import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import Question from '../../components/Question';
import { visible } from '../../lib/logic';

export default function PublicSurvey() {
  const { query: { id } } = useRouter();
  const [data, setData] = useState(null), [values, setValues] = useState([]);
  const [consent, setConsent] = useState(false), [error, setError] = useState('');
  const [busy, setBusy] = useState(false), [done, setDone] = useState(false);
  const call = async options => {
    const res = await fetch(`/api/public/${id}`, options);
    const d = await res.json().catch(() => ({}));
    if (!res.ok) throw Error(d.error || 'Something went wrong. Please try again.');
    return d;
  };
  useEffect(() => { if (id) call().then(setData).catch(e => setError(e.message)); }, [id]);
  const submit = async e => {
    e.preventDefault(); setError(''); setBusy(true);
    try {
      await call({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ values, consent, version: data.version }) });
      setDone(true);
    } catch (e) { setError(e.message); }
    setBusy(false);
  };
  const box = children => <main className="tf-fallback"><div className="tf-fallback-card">{children}</div></main>;
  if (!data) return box(<p role="status">{error || 'Loading…'}</p>);
  if (done) return box(<h1 className="tf-title">{data.thanks || 'Thank you for your response.'}</h1>);
  const shown = visible(data.questions, values);
  return box(<form onSubmit={submit}>
    <h1 className="tf-title">{data.title}</h1>
    {data.description && <p>{data.description}</p>}
    {data.questions.map((q, i) => shown[i] && <section key={i}>
      <h2>{q.text}{q.required ? ' *' : ''}</h2>
      <Question q={q} name={'q' + i} value={values[i]} onChange={v => setValues(old => { const next = [...old]; next[i] = v; return next; })} />
    </section>)}
    <label className="check"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} required /> <span>I agree to take part and for my answers to be recorded.</span></label>
    {error && <p role="alert">{error}</p>}
    <button className="btn" disabled={busy}>{busy ? 'Sending…' : 'Submit'}</button>
  </form>);
}
