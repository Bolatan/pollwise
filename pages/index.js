import { useEffect, useState } from 'react';
import Link from 'next/link';
import QRCode from 'qrcode';
import { api } from '../lib/api';
import Preview from '../components/Preview';
import { TEMPLATES } from '../lib/templates';
import { TYPES, hasOptions, canSkip } from '../lib/logic';
const blank = () => ({ text: '', type: 'text', options: '', rows: '', required: false, skipIf: '', skipTo: '' });
const noSkip = list => list.map(q => ({ ...q, skipIf: '', skipTo: '' }));

const split = text => [...new Set((text || '').split(',').map(o => o.trim()).filter(Boolean))];
const prepare = q => ({ ...q, skipTo: q.skipIf && q.skipTo !== '' ? Number(q.skipTo) : null, options: split(q.options), rows: split(q.rows) });

export default function Home() {
  const [preview, setPreview] = useState(false), [drag, setDrag] = useState(null), [editing, setEditing] = useState(null);
  const drop = to => { if (drag === null || drag === to) return; const next = [...qs]; next.splice(to, 0, ...next.splice(drag, 1)); setQs(noSkip(next)); setDrag(null); };
  const [list, setList] = useState(null), [signedOut, setOut] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [title, setTitle] = useState(''), [qs, setQs] = useState([blank()]);
  const [closesAt, setCloses] = useState(''), [limit, setLimit] = useState(''), [qr, setQr] = useState({});
  const move = i => { const next = [...qs]; [next[i - 1], next[i]] = [next[i], next[i - 1]]; setQs(noSkip(next)); };
  const load = () => api('surveys').then(d => { setList(d); setOut(false); }).catch(e => e.status === 401 ? setOut(true) : setError(e.message));
  useEffect(() => { load(); }, []);
  const run = fn => async e => { e?.preventDefault(); setError(''); try { await fn(e); } catch (x) { setError(x.message); } };
  const edit = (i, k, v) => setQs(qs.map((q, n) => n === i ? { ...q, [k]: v } : q));

  const sign = run(async e => {
    const f = new FormData(e.target);
    const action = e.nativeEvent.submitter.value;
    setNotice('');
    const d = await api(action, { email: f.get('email'), password: f.get('password'), code: f.get('code') });
    if (action === 'register') setNotice(d.message); else await load();
  });
  const create = run(async () => {
    if (editing) await api('questions/' + editing, { title, questions: qs.map(prepare) }, 'PUT');
    else await api('surveys', { title, limit: Number(limit) || null, closesAt: closesAt && new Date(closesAt).toISOString(), questions: qs.map(prepare) });
    setEditing(null);
    setTitle(''); setQs([blank()]); setCloses(''); setLimit(''); await load();
  });

  if (signedOut) return <div className="landing">
    <div className="hero">
      <div>
        <h1>Ask people. See what they say. with From Lagos to Kano, hear what people think</h1>
        <p className="lead">Build a survey in minutes, share it by link or QR code, and watch the answers come in.</p>
      </div>
      <form onSubmit={sign}>
    <h2>Get started free</h2>
    <label>Email<input name="email" type="email" required /></label>
    <label>Password<input name="password" type="password" minLength="8" required /></label>
    <label>Authenticator code (only if you turned it on)<input name="code" inputMode="numeric" /></label>
    <p className="error" role="alert">{error}</p>
    <button value="login">Sign in</button> <button value="register" className="quiet">Create account</button>
    <p role="status">{notice}</p>
    <Link href="/account">Forgot password?</Link>
    <p><a href="/api/oauth/google">Continue with Google</a> · <a href="/api/oauth/microsoft">Continue with Microsoft</a></p>
  </form>
    </div>
    <div className="cards">
      {[['Ask your way', 'Ratings, rankings, matrix, scores and more, with skip logic.'], ['Share anywhere', 'Send a link, show a QR code, email invitations or embed it.'], ['See the answers', 'Live charts, filters, cross-tabs and Excel or CSV downloads.']].map(([t, d]) =>
        <section key={t}><h3>{t}</h3><p>{d}</p></section>)}
    </div>
    <h2>Simple pricing</h2>
    <div className="cards">
      <section><h3>Free</h3><p className="price">₦0</p><p>3 surveys, 100 responses each.</p></section>
      <section><h3>Pro</h3><p className="price">₦5,000</p><p>30 days of unlimited surveys and responses.</p></section>
    </div>
  </div>;
  if (!list) return <p>{error || 'Loading…'}</p>;

  return <>
    <h1>Your surveys</h1>
    <p><Link href="/billing">Plan and billing</Link> <Link href="/security">Security and API</Link></p>
    <button className="quiet" onClick={run(async () => { await api('logout', {}); setList(null); setOut(true); })}>Sign out</button>
    {!list.length && <p>No surveys yet. Create your first one below.</p>}
    {list.map(s => <section key={s._id}>
      <h3>{s.title}{s.archived && ' (archived)'}</h3>
      {s.role === 'owner' && <p>
        <button className="quiet" onClick={run(async () => { await api('duplicate/' + s._id, {}); await load(); })}>Duplicate</button>{' '}
        <button className="quiet" onClick={run(async () => {
          const { survey } = await api('manage/' + s._id);
          setEditing(s._id); setTitle(survey.title);
          setQs(survey.questions.map(q => ({ ...q, options: q.options.join(', '), rows: (q.rows || []).join(', '), skipIf: q.skipIf || '', skipTo: q.skipTo ?? '' })));
        })}>Edit questions</button>{' '}
        <button className="quiet" onClick={run(async () => { await api('archive/' + s._id, {}); await load(); })}>{s.archived ? 'Unarchive' : 'Archive'}</button>
      </p>}
      <Link href={`/s/${s._id}`}>Open survey</Link> <Link href={`/s/${s._id}?results=1`}>View results</Link>{' '}
      {s.role !== 'viewer' && <Link href={`/manage/${s._id}`}>Manage</Link>}{' '}
      <button className="quiet" onClick={run(() => navigator.clipboard.writeText(`${location.origin}/s/${s._id}`))}>Copy link</button>{' '}
      <button className="quiet" onClick={run(async () => setQr({ ...qr, [s._id]: await QRCode.toDataURL(`${location.origin}/s/${s._id}`) }))}>Show QR code</button>{' '}
      {s.role === 'owner' && <button className="quiet" onClick={run(async () => { if (confirm('Delete this survey and its responses?')) { await api('surveys/' + s._id, null, 'DELETE'); await load(); } })}>Delete</button>}
      {qr[s._id] && <img src={qr[s._id]} alt={`QR code for ${s.title}`} />}
    </section>)}
    <h2>{editing ? 'Edit survey (form below)' : 'New survey'}</h2>
    {editing && <button className="quiet" onClick={() => { setEditing(null); setTitle(''); setQs([blank()]); }}>Cancel editing</button>}
    <label>Start from a template<select value="" onChange={e => { setTitle(e.target.value); setQs(TEMPLATES[e.target.value].map(q => ({ ...q }))); }}>
      <option value="" disabled>Choose a template</option>{Object.keys(TEMPLATES).map(t => <option key={t}>{t}</option>)}
    </select></label>
    <form onSubmit={create}>
      <label>Title<input value={title} onChange={e => setTitle(e.target.value)} required /></label>
      {qs.map((q, i) => <section key={i} onDragOver={e => e.preventDefault()} onDrop={() => drop(i)}>
        <div draggable onDragStart={e => { e.dataTransfer.setData('text/plain', String(i)); setDrag(i); }} style={{ cursor: 'grab' }}>⠿ Drag to reorder</div>
        <label>Question {i + 1}<input value={q.text} onChange={e => edit(i, 'text', e.target.value)} required /></label>
        <label>Answer type<select value={q.type} onChange={e => setQs(qs.map((x, n) => n === i ? { ...x, type: e.target.value, skipIf: '', skipTo: '' } : x))}>
          {Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select></label>
        {hasOptions(q.type) && <label>Options, separated by commas<input value={q.options} onChange={e => edit(i, 'options', e.target.value)} required /></label>}
        {q.type === 'matrix' && <label>Statements, separated by commas (the options above are the scale)<input value={q.rows || ''} onChange={e => edit(i, 'rows', e.target.value)} required /></label>}
        <label className="row"><input type="checkbox" checked={q.required} onChange={e => edit(i, 'required', e.target.checked)} />Required</label>
        {canSkip(q.type) && i < qs.length - 1 && <>
          <label>Skip logic: if the answer is exactly<input value={q.skipIf} onChange={e => edit(i, 'skipIf', e.target.value)} /></label>
          <label>then go to<select value={q.skipTo} onChange={e => edit(i, 'skipTo', e.target.value)}>
            <option value="">Next question</option>
            {qs.map((_, n) => n > i + 1 && <option key={n} value={n + 1}>Question {n + 1}</option>)}
            <option value="0">End of survey</option>
          </select></label>
        </>}
        {i > 0 && <button type="button" className="quiet" onClick={() => move(i)}>Move up</button>}{' '}
        {qs.length > 1 && <button type="button" className="quiet" onClick={() => setQs(noSkip(qs.filter((_, n) => n !== i)))}>Remove question</button>}
      </section>)}
      <label>Closes on (optional)<input type="datetime-local" value={closesAt} onChange={e => setCloses(e.target.value)} /></label>
      <label>Response limit (optional)<input type="number" min="1" value={limit} onChange={e => setLimit(e.target.value)} /></label>
      <button type="button" className="quiet" onClick={() => setQs([...qs, blank()])}>Add question</button> <button type="button" className="quiet" onClick={() => setPreview(!preview)}>{preview ? 'Hide preview' : 'Preview'}</button>{' '}<button>{editing ? 'Save changes' : 'Publish survey'}</button>
      {preview && <Preview title={title} questions={qs.map(prepare)} />}
      <p className="error" role="alert">{error}</p>
    </form>
  </>;
}
