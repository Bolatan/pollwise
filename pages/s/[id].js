import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { api } from '../../lib/api';
import Results from '../../components/Results';
import Question from '../../components/Question';
import { visible } from '../../lib/logic';

export default function Survey() {
  const { query: { id, results, i: invite }, isReady } = useRouter();
  const [data, setData] = useState(null), [values, setValues] = useState([]), [error, setError] = useState(''), [done, setDone] = useState(false), [who, setWho] = useState('');
  useEffect(() => {
    if (!isReady) return;
    setData(null);
    try { setValues(JSON.parse(localStorage.getItem('draft-' + id)) || []); } catch {}
    const load = () => api(`${results ? 'results' : 'public'}/${id}`).then(setData).catch(e => setError(e.message));
    load();
    if (results) { const t = setInterval(load, 5000); return () => clearInterval(t); }
  }, [isReady, id, results]);
  if (!data) return <p>{error || 'Loading…'}</p>;

  if (results) return data.survey ? <>
    <h1>{data.survey.title}</h1>
    <p><a href={`/api/export/${id}`}>Download CSV</a> <a href={`/api/export/${id}?format=xlsx`}>Download Excel</a> <button className="quiet" onClick={() => window.print()}>Print or save as PDF</button></p>
    <Results {...data} />
    {data.rows.some(r => r.who) && <section><h3>Respondents</h3><ul>{data.rows.filter(r => r.who).map(r => <li key={r._id}>{r.who}</li>)}</ul></section>}
  </> : null;
  if (done) return <h1>{data.thanks || 'Thank you. Your response was recorded.'}</h1>;
  let answered = false;
  try { answered = data.once && localStorage.getItem('done-' + id); } catch {}
  if (answered) return <h1>You have already answered this survey.</h1>;

  if (data.closed) return <h1>This survey is not open for responses.</h1>;
  const shown = visible(data.questions, values);
  const set = (i, v) => setValues(old => { const next = [...old]; next[i] = v; try { localStorage.setItem('draft-' + id, JSON.stringify(next)); } catch {} return next; });
  const submit = async e => {
    e.preventDefault(); setError('');
    try { await api('public/' + id, { values, invite, who }); try { localStorage.removeItem('draft-' + id); localStorage.setItem('done-' + id, '1'); } catch {} setDone(true); } catch (x) { setError(x.message); }
  };
  return <form onSubmit={submit} style={data.color ? { '--brand': data.color } : undefined}>
    {data.logo && <img src={data.logo} alt="Logo" style={{ maxWidth: 160 }} />}
    <h1>{data.title}</h1>
    <p>{data.identified ? 'The survey owner will see your name or email with your answers.' : 'Your name and email are not recorded with your answers.'} Please avoid sharing sensitive details you do not need to.</p>
    {data.identified && <label>Your name or email<input value={who} onChange={e => setWho(e.target.value)} required maxLength="200" /></label>}
    {data.questions.map((q, i) => shown[i] && <Question key={i} q={q} name={'q' + i} value={values[i]} onChange={v => set(i, v)} />)}
    <p className="error" role="alert">{error}</p>
    <button>Send response</button>{' '}
    <button type="button" className="quiet" onClick={() => api('report/' + id, {}).then(d => setError(d.message)).catch(e => setError(e.message))}>Report abuse</button>
  </form>;
}
