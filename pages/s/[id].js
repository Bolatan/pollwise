import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import { api } from '../../lib/api';
import Results from '../../components/Results';
import Question from '../../components/Question';
import Brand from '../../components/Brand';
import { IconArrowLeft, IconArrowRight } from '../../components/Icons';
import { visible } from '../../lib/logic';

const isAnswered = (q, v) => {
  if (q.type === 'matrix') return q.rows.every((_, r) => v?.[r]);
  if (q.type === 'ranking') return Array.isArray(v) && v.length === q.options.length;
  if (q.type === 'multi') return Array.isArray(v) && v.length > 0;
  if (['rating', 'nps', 'single', 'dropdown'].includes(q.type)) return v !== '' && v != null;
  return String(v ?? '').trim() !== '';
};

const requiredMessage = q => {
  if (q.type === 'multi') return 'Choose at least one option to continue.';
  if (q.type === 'ranking') return 'Rank every option to continue.';
  if (q.type === 'matrix') return 'Pick an answer for every row to continue.';
  if (['rating', 'nps', 'single', 'dropdown'].includes(q.type)) return 'Choose an answer to continue.';
  return 'Please fill this in to continue.';
};

export default function Survey() {
  const { query: { id, results, i: invite }, isReady } = useRouter();
  const [data, setData] = useState(null), [values, setValues] = useState([]), [error, setError] = useState('');
  const [qError, setQError] = useState(''), [done, setDone] = useState(false), [who, setWho] = useState('');
  const [phase, setPhase] = useState('intro'), [cur, setCur] = useState(0), [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isReady) return;
    setData(null); setError(''); setQError(''); setDone(false); setPhase('intro'); setCur(0);
    try { setValues(JSON.parse(localStorage.getItem('draft-' + id)) || []); } catch {}
    const load = () => api(`${results ? 'results' : 'public'}/${id}`).then(setData).catch(e => setError(e.message));
    load();
    if (results) { const t = setInterval(load, 5000); return () => clearInterval(t); }
  }, [isReady, id, results]);

  const questions = data?.questions || [];
  const shown = data && !results ? visible(questions, values) : [];
  const remaining = shown.filter(Boolean).length;
  const position = shown.slice(0, cur + 1).filter(Boolean).length;
  const q = questions[cur];

  const set = (i, v) => {
    setQError('');
    setValues(old => { const next = [...old]; next[i] = v; try { localStorage.setItem('draft-' + id, JSON.stringify(next)); } catch {} return next; });
  };

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await api('public/' + id, { values, invite, who });
      try { localStorage.removeItem('draft-' + id); localStorage.setItem('done-' + id, '1'); } catch {}
      setDone(true);
    } catch (x) { setQError(x.message); }
    setBusy(false);
  };

  const beginQuestions = () => {
    const first = shown.findIndex(Boolean);
    setQError(''); setCur(first === -1 ? 0 : first); setPhase('question');
  };
  const start = () => {
    setQError('');
    if (data.identified) { setPhase('who'); return; }
    beginQuestions();
  };
  const goWho = () => {
    if (!who.trim()) { setQError('Enter your name or email to continue.'); return; }
    beginQuestions();
  };
  const advance = () => {
    if (busy || !data) return;
    if (q && q.required && !isAnswered(q, values[cur])) { setQError(requiredMessage(q)); return; }
    setQError('');
    const fresh = visible(questions, values);
    const next = fresh.findIndex((s, i) => s && i > cur);
    if (next === -1) { submit(); return; }
    setCur(next);
  };
  const back = () => {
    setQError('');
    if (cur === 0) { setPhase(data.identified ? 'who' : 'intro'); return; }
    let prev = -1;
    for (let i = cur - 1; i >= 0; i--) if (shown[i]) { prev = i; break; }
    if (prev === -1) setPhase(data.identified ? 'who' : 'intro'); else setCur(prev);
  };
  const reportAbuse = () => api('report/' + id, {}).then(d => setQError(d.message)).catch(e => setQError(e.message));

  useEffect(() => {
    if (!data || results || done) return;
    const onKey = e => {
      if (e.key !== 'Enter') return;
      if (e.isComposing || e.keyCode === 229) return;
      const tag = e.target?.tagName;
      if (tag === 'BUTTON' || tag === 'A' || tag === 'SELECT') return;
      if (tag === 'TEXTAREA' && !(e.metaKey || e.ctrlKey)) return;
      e.preventDefault();
      if (phase === 'intro') start();
      else if (phase === 'who') goWho();
      else if (phase === 'question') advance();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  if (!data) return <div className="tf-fallback"><p role="status">{error || 'Loading…'}</p></div>;

  if (results) return data.survey ? <>
    <div className="page">
      <Link className="back-link" href={`/s/${id}`}>← Back to survey</Link>
      <header className="page-head">
        <div>
          <p className="eyebrow">Results</p>
          <h1>{data.survey.title}</h1>
        </div>
        <div className="page-actions no-print">
          <a className="btn btn-outline btn-sm" href={`/api/export/${id}`}>Download CSV</a>
          <a className="btn btn-outline btn-sm" href={`/api/export/${id}?format=xlsx`}>Download Excel</a>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => window.print()}>Print or save as PDF</button>
        </div>
      </header>
      <Results {...data} />
      {data.rows.some(r => r.who) && <section className="card result-card section-block">
        <h3 className="result-q">Respondents</h3>
        <ul className="result-answers">{data.rows.filter(r => r.who).map(r => <li key={r._id}>{r.who}</li>)}</ul>
      </section>}
    </div>
  </> : null;

  const themeStyle = data.color ? { '--brand': data.color } : undefined;
  const themeClass = `tf-page${data.color ? ' is-branded' : ''}`;
  const base = data.identified ? 1 : 0;
  const total = remaining + base;
  const stepNo = done ? total : phase === 'intro' ? 0 : phase === 'who' ? 1 : base + position;
  const progress = total ? Math.min(100, Math.round(stepNo / total * 100)) : 0;

  if (done) return <div className={themeClass} style={themeStyle}>
    <div className="tf-main">
      <div className="tf-stage tf-done">
        <p className="tf-eyebrow">Submitted</p>
        <h1 className="tf-title">{data.thanks || 'Thank you. Your response was recorded.'}</h1>
        <p className="tf-note">Your answers were sent to the survey owner.</p>
        <div className="tf-actions">
          <Link href="/" className="btn tf-ok">Make your own survey <IconArrowRight /></Link>
        </div>
      </div>
    </div>
    <div className="tf-footer"><span>Powered by Pollwise</span></div>
  </div>;

  let already = false;
  try { already = data.once && localStorage.getItem('done-' + id); } catch {}
  if (already) return <div className="tf-fallback"><div className="tf-fallback-card">
    <p className="tf-eyebrow">Pollwise</p>
    <h1 className="tf-title">You have already answered this survey.</h1>
  </div></div>;

  if (data.closed) return <div className="tf-fallback"><div className="tf-fallback-card">
    <p className="tf-eyebrow">Pollwise</p>
    <h1 className="tf-title">This survey is not open for responses.</h1>
  </div></div>;

  return <div className={themeClass} style={themeStyle}>
    <div className="tf-topbar">
      <div className="tf-progress" role="progressbar" aria-label="Survey progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
        <span style={{ width: progress + '%' }} />
      </div>
      <div className="tf-topbar-inner">
        <Brand />
        <span className="tf-step-count">
          {phase === 'question' ? `${position} of ${remaining}` : phase === 'who' ? 'About you' : `${remaining} ${remaining === 1 ? 'question' : 'questions'}`}
        </span>
      </div>
    </div>

    <div className="tf-main">
      {phase === 'intro' && <div className="tf-stage tf-intro" key="intro">
        {data.logo && <img className="tf-logo" src={data.logo} alt="Logo" />}
        <div>
          <p className="tf-eyebrow">Welcome</p>
          <h1 className="tf-title">{data.title}</h1>
        </div>
        <p className="tf-note">
          {data.identified ? 'The survey owner will see your name or email with your answers.' : 'Your name and email are not recorded with your answers.'}
          {' '}Please avoid sharing sensitive details you do not need to.
        </p>
        {qError && <p className="tf-error" role="alert">{qError}</p>}
        <div className="tf-actions">
          <button type="button" className="btn tf-ok" onClick={start}>Start <IconArrowRight /></button>
          <span className="tf-hint">press <span className="tf-kbd">Enter</span> ↵</span>
        </div>
      </div>}

      {phase === 'who' && <form className="tf-stage" key="who" onSubmit={e => e.preventDefault()}>
        <p className="tf-eyebrow">About you</p>
        <fieldset className="tf-question">
          <legend className="tf-question-text">Your name or email<span className="tf-required" aria-hidden="true">*</span></legend>
          <input className="tf-input" value={who} onChange={e => { setWho(e.target.value); setQError(''); }} maxLength="200" autoComplete="name" placeholder="Type your answer here…" aria-label="Your name or email" autoFocus />
        </fieldset>
        {qError && <p className="tf-error" role="alert">{qError}</p>}
        <div className="tf-actions">
          <button type="button" className="btn tf-ok" onClick={goWho}>Continue <IconArrowRight /></button>
          <button type="button" className="btn btn-ghost tf-back" onClick={() => { setQError(''); setPhase('intro'); }}><IconArrowLeft /> Back</button>
        </div>
      </form>}

      {phase === 'question' && q && <form className="tf-stage" key={cur} onSubmit={e => e.preventDefault()} noValidate>
        <p className="tf-eyebrow">{position} <span aria-hidden="true">→</span> {remaining}</p>
        <Question q={q} name={'q' + cur} value={values[cur]} onChange={v => set(cur, v)} autoFocus />
        {qError && <p className="tf-error" role="alert">{qError}</p>}
        <div className="tf-actions">
          <button type="button" className="btn tf-ok" onClick={advance} disabled={busy}>{busy ? 'Sending…' : 'OK'} <IconArrowRight /></button>
          <button type="button" className="btn btn-ghost tf-back" onClick={back}><IconArrowLeft /> Back</button>
          <span className="tf-hint">{q.type === 'long'
            ? <>press <span className="tf-kbd">Ctrl</span> + <span className="tf-kbd">Enter</span></>
            : <>press <span className="tf-kbd">Enter</span> ↵</>}</span>
        </div>
      </form>}
    </div>

    <div className="tf-footer">
      <button type="button" className="tf-report" onClick={reportAbuse}>Report abuse</button>
      <span>Powered by Pollwise</span>
    </div>
  </div>;
}
