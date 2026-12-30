import BrowserCall from '../../components/BrowserCall';
import {sensitiveQuestion} from '../../lib/structured-fields';
import {useAudioAudit} from '../../lib/use-audio-audit';
import ReportLogos from '../../components/ReportLogos';
import Insights from '../../components/Insights';
import { send } from '../../lib/offline';
import { useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import { api } from '../../lib/api';
import Results from '../../components/Results';
import Question from '../../components/Question';
import Brand from '../../components/Brand';
import { IconArrowLeft, IconArrowRight } from '../../components/Icons';
import { answerConstraint } from '../../lib/field-rules';
import LanguageSelect from '../../components/LanguageSelect';
import { visible, resolveAnswers } from '../../lib/logic';
import { draftKey, readDraft, saveDraft, removeDraft } from '../../lib/drafts';
import LocationFields from '../../components/LocationFields';
import { captureGps, GPS_ERRORS } from '../../lib/gps';

const isAnswered = (q, v) => {
  if (q.type === 'matrix') return q.rows.every((_, r) => v?.[r]);
  if (q.type === 'ranking') return Array.isArray(v) && v.length === q.options.length;
  if (q.type === 'multi' || q.type === 'repeat') return Array.isArray(v) && v.length > 0;
  if (['rating', 'nps', 'single', 'dropdown'].includes(q.type)) return v !== '' && v != null;
  return String(v ?? '').trim() !== '';
};

const requiredMessage = q => {
  if (q.type === 'repeat') return 'Add at least one entry to continue.';
  if (q.type === 'multi') return 'Choose at least one option to continue.';
  if (q.type === 'ranking') return 'Rank every option to continue.';
  if (q.type === 'matrix') return 'Pick an answer for every row to continue.';
  if (['rating', 'nps', 'single', 'dropdown'].includes(q.type)) return 'Choose an answer to continue.';
  return 'Please fill this in to continue.';
};

const rememberNext = () => { try { sessionStorage.setItem('pw-next', location.pathname + location.search); } catch {} };

function Gate({ eyebrow, title, note, children }) {
  return <div className="tf-fallback">
    <div className="tf-fallback-card tf-gate">
      <p className="tf-eyebrow">{eyebrow}</p>
      <h1 className="tf-title">{title}</h1>
      {note && <p className="tf-note">{note}</p>}
      <div className="tf-actions">{children}</div>
    </div>
  </div>;
}

export default function Survey() {
  const { query: { id, results, caseId, callId }, isReady } = useRouter();
  const [data, setData] = useState(null), [error, setError] = useState(null), [values, setValues] = useState([]);
  const [qError, setQError] = useState(''), [done, setDone] = useState(false), [who, setWho] = useState('');
  const [phase, setPhase] = useState('intro'), [cur, setCur] = useState(0), [busy, setBusy] = useState(false);

  const [language,setLanguage]=useState('en');
  const [auditConsent,setAuditConsent]=useState(false),[navConsent,setNavConsent]=useState(false),[prefillConsent,setPrefillConsent]=useState(false),[offlineReuseConsent,setOfflineReuseConsent]=useState(false),[prefillStatus,setPrefillStatus]=useState('');const audio=useAudioAudit();
  const [consent,setConsent]=useState(false), [location,setLocation]=useState({state:'',lga:'',ward:''}), [queued,setQueued]=useState(false), [gps,setGps]=useState(null);
  const [gpsConsent,setGpsConsent]=useState(false), [gpsStatus,setGpsStatus]=useState(''), [gpsBusy,setGpsBusy]=useState(false);
  const gpsAttempt=useRef(0);
  const started=useRef(null),submission=useRef(null),times=useRef([]),visit=useRef(null),navigation=useRef([]);
  const recordTiming=()=>{if(visit.current){const {index,start}=visit.current;const seconds=(performance.now()-start)/1000;times.current[index]=(times.current[index]||0)+seconds;if(navConsent&&consent&&navigation.current.length<200)navigation.current.push({question:index,seconds});visit.current=null;}};
  useEffect(()=>{if(phase==='question'&&consent&&!done){visit.current={index:cur,start:performance.now()};}else visit.current=null;},[phase,cur,consent,done]);
  useEffect(() => {
    if (!isReady) return;
    gpsAttempt.current++;audio.discard();setAuditConsent(false);setNavConsent(false);navigation.current=[];setPrefillConsent(false);setOfflineReuseConsent(false);setPrefillStatus('');setConsent(false);setLocation({state:'',lga:'',ward:''});setQueued(false);setGps(null);setGpsConsent(false);setGpsStatus('');setGpsBusy(false);started.current=null;submission.current=null;times.current=[];visit.current=null;setData(null); setError(null); setQError(''); setDone(false); setPhase('intro'); setCur(0); setValues([]); setWho('');
    const query=new URLSearchParams();if(caseId&&!results)query.set('caseId',caseId);if(callId&&!results)query.set('callId',callId);
    const load = () => api(`${results ? 'results' : 'interview'}/${id}${query.size?'?'+query.toString():''}`)
      .then(d => { setData(d); setError(null);if(!results)submission.current=d.interviewUid||null; })
      .catch(e => setError({ message: e.message, status: e.status }));
    load();
    if (results) { const t = setInterval(load, 5000); return () => {clearInterval(t);gpsAttempt.current++;}; }
    return () => {gpsAttempt.current++;};
  }, [isReady, id, results, caseId, callId]);

  const questions = data?.questions || [];
  const resolved= data && !results ? resolveAnswers(questions,values):{shown:[],values:[]};
  const shown=resolved.shown;
  const remaining = shown.filter(Boolean).length;
  const position = shown.slice(0, cur + 1).filter(Boolean).length;
  const q = questions[cur];

  const [draft,setDraft]=useState(null);
  const key = data?.interviewerId && !results && !data.call && !data.auditSelected && !data.prefillAvailable && !data.auditNavigation && !questions.some(sensitiveQuestion) && !data.case ? draftKey(data.interviewerId, id, caseId) : null;
  useEffect(() => { setDraft(key ? readDraft(key, data.questionnaireVersion) : null); }, [data]);
  useEffect(() => {
    if (!key) return;
    if (done) { removeDraft(key); return; }
    if (phase !== 'question' || (data.consentRequired && !consent) || !values.some(v => v != null && v !== '')) return;
    saveDraft(key, { version: data.questionnaireVersion, values, who, consent, location, cur, uid: submission.current ||= crypto.randomUUID(), elapsed: Date.now() - (started.current || Date.now()), times: times.current });
  }, [key, phase, values, who, consent, location, cur, done]);
  const resume = () => {
    setValues(draft.values); setWho(draft.who); setConsent(draft.consent); setLocation(draft.location); setCur(draft.cur);
    submission.current = draft.uid; started.current = Date.now() - draft.elapsed; times.current = Array.from(draft.times, t => t ?? undefined);
    setDraft(null); setQError(''); setPhase('question');
  };
  const set = (i, v) => {
    setQError('');
    setValues(old => { const next = [...old]; next[i] = v; return next; });
  };

  const submit = async () => {
    if (busy) return;
    if(auditConsent&&(/Recording consented|Waiting for|Preparing/.test(audio.status))){setQError('Stop the audit or wait for it to finish, or withdraw recording consent before submitting.');return;}
    setBusy(true);
    try {
      submission.current ||= crypto.randomUUID();
      const payload={ values, who, caseId:data.case?._id, questionTimes:consent?times.current:undefined,navigationAuditConsent:consent&&navConsent,navigationAudit:consent&&navConsent?navigation.current:undefined, interviewerId:data.interviewerId, questionnaireVersion:data.questionnaireVersion, consent, ...location, gpsConsent:gpsConsent&&Boolean(gps),gps:gpsConsent?gps:null, duration:Math.round((Date.now()-(started.current||Date.now()))/1000), uid:submission.current,callId:data.call?.id,prefillConsent:consent&&prefillConsent,offlineReuseConsent:consent&&offlineReuseConsent,...(auditConsent&&audio.data?{audioAuditConsent:true,audioAudit:audio.data}:{})};
      const result=data.call||data.auditSelected||data.prefillAvailable||data.auditNavigation||data.case||questions.some(sensitiveQuestion)?await api('interview/'+id,payload).then(()=>({queued:false})):await send(id,payload);
      audio.discard();setQueued(result.queued);
      setDone(true);
    } catch (x) { setQError(x.message); }
    setBusy(false);
  };

  const beginQuestions = () => {
    const first = shown.findIndex(Boolean);
    setQError(''); setCur(first === -1 ? 0 : first); setPhase('question');
  };
  const cancelGps = () => {gpsAttempt.current++;setGpsBusy(false);setGpsStatus('');};
  const clearGps = () => {cancelGps();setGps(null);};
  const changeGpsConsent = checked => {setGpsConsent(checked);if(!checked)clearGps();};
  const changeConsent = checked => {setConsent(checked);if(!checked){audio.discard();setAuditConsent(false);if(prefillConsent||questions.some(sensitiveQuestion))setValues([]);setPrefillConsent(false);setOfflineReuseConsent(false);setPrefillStatus('');times.current=[];navigation.current=[];setNavConsent(false);visit.current=null;setGpsConsent(false);clearGps();}};
  const getGps = async () => {
    if (!gpsConsent || (data.consentRequired && !consent) || gpsBusy) return;
    const attempt=++gpsAttempt.current;
    const current=()=>gpsAttempt.current===attempt;
    setGpsBusy(true);setGpsStatus('Finding your location…');setGps(null);
    const result=await captureGps({navigator:window.navigator,secure:window.isSecureContext,isCurrent:current,onRetry:()=>{if(current())setGpsStatus('Retrying with standard accuracy…');}});
    if(!current())return;
    setGpsBusy(false);
    if(result.gps){setGps(result.gps);setGpsStatus('');}
    else if(result.error)setGpsStatus(GPS_ERRORS[result.error]);
  };
  const start = () => {
    setQError('');
    if((data.consentRequired||data.call||prefillConsent||auditConsent||questions.some(sensitiveQuestion))&&!consent){setQError('Confirm respondent consent before starting.');return;}
    if(gpsBusy)cancelGps(); // GPS is optional; discard late results when starting.
    started.current ||= Date.now();
    if(data.auditSelected&&auditConsent&&consent&&!audio.status)audio.start(data.auditSeconds||20);
    if (data.identified) { setPhase('who'); return; }
    beginQuestions();
  };
  const loadPrefill=async()=>{if(!consent||!prefillConsent||!data.case)return;setBusy(true);setPrefillStatus('');try{const d=await api('interview/'+id+'/prefill',{caseId:data.case._id||caseId,consent:true});setValues(old=>{const next=[...old];for(const item of d.values)next[item.index]=item.value;return next;});setPrefillStatus(d.values.length?d.values.length+' answer(s) loaded. Confirm and edit each answer with the respondent.':'No eligible prior answers.');}catch(e){setPrefillStatus(e.message);}finally{setBusy(false);}};
  const goWho = () => {
    if (!who.trim()) { setQError('Enter the respondent’s name or email to continue.'); return; }
    beginQuestions();
  };
  const advance = () => {
    if (busy || !data) return;
    if(q&&answerConstraint(q,resolved.values[cur])){setQError(answerConstraint(q,resolved.values[cur]));return;}
    if (q && q.required && q.type!=='calculate' && !isAnswered(q, resolved.values[cur])) { setQError(requiredMessage(q)); return; }
    setQError('');
    recordTiming();
    const fresh = visible(questions, values);
    const next = fresh.findIndex((s, i) => s && i > cur);
    if (next === -1) { submit(); return; }
    setCur(next);
  };
  const back = () => {
    recordTiming();
    setQError('');
    if (cur === 0) { setPhase(data.identified ? 'who' : 'intro'); return; }
    let prev = -1;
    for (let i = cur - 1; i >= 0; i--) if (shown[i]) { prev = i; break; }
    if (prev === -1) setPhase(data.identified ? 'who' : 'intro'); else setCur(prev);
  };

  useEffect(() => {
    if (!data || results || done) return;
    const onKey = e => {
      if (e.key !== 'Enter'||busy||q?.type==='xlsform'&&phase==='question') return;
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

  if (!data) {
    if (!error) return <div className="tf-fallback"><p role="status">Loading…</p></div>;
    if (error.status === 401) return <Gate eyebrow="Sign in required"
      title={results ? 'Sign in to view this report.' : 'Interviews are conducted by field agents and admins.'}
      note="Sign in with your FieldSense account to continue. Accounts are created by your administrator.">
      <Link href="/#signin" className="btn tf-ok" onClick={rememberNext}>Sign in <IconArrowRight /></Link>
    </Gate>;
    if (error.status === 403 && /field agents|admins/i.test(error.message)) return <Gate eyebrow="Restricted" title="Only field agents and admins can conduct interviews."
      note="Your account cannot open this survey as an interviewer. Corporate clients read the studies conducted on their behalf from their reports portal.">
      <Link href="/" className="btn tf-ok">Go to your workspace <IconArrowRight /></Link>
    </Gate>;
    return <Gate eyebrow="FieldSense" title={error.message || 'This page is unavailable.'}
      note="If you followed an old link, ask your administrator for an up-to-date one.">
      <Link href="/" className="btn tf-ok">Back to FieldSense</Link>
    </Gate>;
  }

  if (results) {
    const clientView = data.role === 'client';
    return <>
      <div className="page">
        <Link className="back-link" href={clientView ? '/' : `/s/${id}`}>{clientView ? '← Back to your reports' : '← Back to interview'}</Link>
        <header className="page-head result-page-head">
          <div>
            <p className="eyebrow">{clientView ? 'Client report' : 'Results'}</p>
            <h1>{data.survey.title}</h1>
          </div>
          <div className="page-actions no-print">
            <a className="btn btn-outline btn-sm" href={`/api/export/${id}`}>Download CSV</a>
            <a className="btn btn-outline btn-sm" href={`/api/export/${id}?format=xlsx`}>Download Excel</a>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => window.print()}>Print or save as PDF</button>
          </div>
        </header>
        <p><a href={`/api/export/${id}?format=pptx`}>Download PowerPoint</a></p>
        <ReportLogos id={id} />
        <Insights id={id} {...data} />
        <Results {...data} />
        {data.rows.some(r => r.who) && <section className="card result-card section-block">
          <h3 className="result-q">Respondents</h3>
          <ul className="result-answers">{data.rows.filter(r => r.who).map(r => <li key={r._id}>{r.who}</li>)}</ul>
        </section>}
      </div>
    </>;
  }

  const themeStyle = data.color ? { '--brand': data.color } : undefined;
  const themeClass = `tf-page${data.color ? ' is-branded' : ''}`;
  const base = data.identified ? 1 : 0;
  const total = remaining + base;
  const stepNo = done ? total : phase === 'intro' ? 0 : phase === 'who' ? 1 : base + position;
  const progress = total ? Math.min(100, Math.round(stepNo / total * 100)) : 0;

  if (done) return <div className={themeClass} style={themeStyle}>
    <div className="tf-main">
      <div className="tf-stage tf-done">
        <p className="tf-eyebrow">Interview recorded</p>
        <h1 className="tf-title">{data.thanks || 'Thank you. The response was recorded.'}</h1>
        <p className="tf-note">{queued ? "Saved on this device; waiting for connection. " : "Submitted to FieldSense. "}The answers are recorded against your agent account{data.interviewer ? ` (${data.interviewer})` : ''}, ready for the report.</p>
        <div className="tf-actions">
          <Link href={data.call?"/telephone":"/"} className="btn tf-ok">{data.call?"Back to call queue":"Back to your workspace"} <IconArrowRight /></Link>
        </div>
      </div>
    </div>
    <div className="tf-footer"><span>Powered by <a href="https://opensourcenet.com.ng" target="_blank" rel="noopener noreferrer">techtrends</a></span></div>
  </div>;

  if (data.closed) return <Gate eyebrow="Field interview" title="This survey is not open for interviews."
    note="It may have reached its response limit, passed its closing date, or been archived.">
    <Link href="/" className="btn tf-ok">Back to your workspace <IconArrowRight /></Link>
  </Gate>;

  return <div className={themeClass} style={themeStyle}>
    <div className="tf-topbar">
      <div className="tf-progress" role="progressbar" aria-label="Survey progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
        <span style={{ width: progress + '%' }} />
      </div>
      <div className="tf-topbar-inner">
        <Brand />{data.case&&<span>Case {data.case.reference}</span>}
        <span className="tf-step-count">
          {phase === 'question' ? `${position} of ${remaining}` : phase === 'who' ? 'Respondent' : `${remaining} ${remaining === 1 ? 'question' : 'questions'}`}
        </span>
      </div>
    </div>

    <div className="tf-main">
      {data.call?.webRtcAvailable&&<BrowserCall taskId={data.call.id}/>}
      {auditConsent&&audio.status&&<div className="card form-row" role="status"><strong>{audio.status}</strong>{audio.status.startsWith("Recording consented")&&<button className="btn btn-outline btn-sm" onClick={audio.stop}>Stop recording</button>}<button className="btn btn-outline btn-sm" onClick={()=>{audio.discard();setAuditConsent(false);}}>Withdraw recording consent and discard</button></div>}
      {phase === 'intro' && <div className="tf-stage tf-intro" key="intro">
        {draft && <div role="status">
          <p>An unfinished interview from {new Date(draft.at).toLocaleString()} is saved on this device. Photos, recordings, files and GPS need to be captured again.</p>
          <button type="button" className="btn btn-sm" onClick={resume}>Resume</button>{' '}
          <button type="button" className="btn btn-outline btn-sm" onClick={() => { removeDraft(key); setDraft(null); }}>Discard</button>
        </div>}
        {data.logo && <img className="tf-logo" src={data.logo} alt="Logo" />}
        <div>
          <p className="tf-eyebrow">{data.call?"Telephone interview":"Field interview"}</p>
          <h1 className="tf-title">{data.title}</h1>{data.description && <p>{data.description}</p>}
        </div>
        <p className="tf-note">
          {data.identified ? 'Ask the respondent for their name or email; it will be stored with their answers. ' : 'Responses are recorded without the respondent’s name. '}
          Read each question aloud and record the answer as you go.
        </p>
        {qError && <p className="tf-error" role="alert">{qError}</p>}
        <div className="tf-actions">
          <LanguageSelect questions={questions} language={language} onChange={setLanguage}/>
          <LocationFields value={location} onChange={setLocation}/>
          {(data.consentRequired||data.call||data.auditSelected||data.prefillAvailable||data.auditNavigation||questions.some(q=>q.minSeconds>0||sensitiveQuestion(q))||data.case)&&<label className="check"><input type="checkbox" checked={consent} disabled={busy} onChange={e=>changeConsent(e.target.checked)}/> Respondent has given informed consent{questions.some(q=>q.minSeconds>0)?', including question timing for quality assurance':''}.</label>}
          {data.case&&<label className="check"><input type="checkbox" checked={offlineReuseConsent} disabled={!consent||busy} onChange={e=>setOfflineReuseConsent(e.target.checked)}/> Respondent explicitly permits approved mapped answers from this case to be prepared in an encrypted offline vault for a later follow-up interview. Optional; fresh consent will still be required before reuse.</label>}{data.auditNavigation&&<label className="check"><input type="checkbox" checked={navConsent} disabled={!consent||busy} onChange={e=>{setNavConsent(e.target.checked);if(!e.target.checked)navigation.current=[];}}/> Respondent separately agrees to record question visit order and timing for quality review. No answer content is included in this log.</label>}{data.prefillAvailable&&<><label className="check"><input type="checkbox" checked={prefillConsent} disabled={!consent||busy} onChange={e=>{setPrefillConsent(e.target.checked);if(!e.target.checked){setValues([]);setPrefillStatus('');}}}/> Respondent agrees to retrieve previously provided case answers for confirmation.</label><button className="btn btn-outline" disabled={!prefillConsent||!consent||busy} onClick={loadPrefill}>Load prior case answers</button>{prefillStatus&&<p role="status">{prefillStatus}</p>}</>}{data.auditSelected&&<label className="check"><input type="checkbox" checked={auditConsent} disabled={!consent} onChange={e=>{setAuditConsent(e.target.checked);if(!e.target.checked)audio.discard();}}/> Respondent separately agrees to record up to {data.auditSeconds||20} seconds of audio for quality review by authorised reviewers. They may decline or withdraw without affecting participation.</label>}
          {!data.call&&<><label className="check"><input type="checkbox" checked={gpsConsent} disabled={data.consentRequired&&!consent} onChange={e=>changeGpsConsent(e.target.checked)}/> Respondent agrees to optional GPS recording.</label>
          <div className="form-row">
            {gps?<button type="button" className="btn btn-outline" onClick={clearGps}>Remove captured location</button>:<button type="button" className="btn btn-outline" disabled={!gpsConsent||gpsBusy||(data.consentRequired&&!consent)} onClick={getGps}>Capture GPS</button>}
            {gpsBusy&&<button type="button" className="btn btn-outline" onClick={cancelGps}>Cancel GPS</button>}
          </div>
          {gpsStatus&&<p role="status">{gpsStatus}</p>}
          {gps&&<p role="status">Location captured · Estimated accuracy ±{Math.round(gps.accuracy)} m{gps.accuracy>100?' (approximate; retry if needed)':''}</p>}
          <p className="tf-note">GPS is optional. You can use the manual location fields or start the interview without coordinates.</p></>}
          <button type="button" className="btn tf-ok" disabled={busy} onClick={start}>Start interview <IconArrowRight /></button>
          <span className="tf-hint">press <span className="tf-kbd">Enter</span> ↵</span>
        </div>
      </div>}

      {phase === 'who' && <form className="tf-stage" key="who" onSubmit={e => e.preventDefault()}>
        <p className="tf-eyebrow">Respondent</p>
        <fieldset className="tf-question">
          <legend className="tf-question-text">Respondent’s name or email<span className="tf-required" aria-hidden="true">*</span></legend>
          <input className="tf-input" value={who} onChange={e => { setWho(e.target.value); setQError(''); }} maxLength="200" autoComplete="off" placeholder="Type their name or email…" aria-label="Respondent name or email" autoFocus />
        </fieldset>
        {qError && <p className="tf-error" role="alert">{qError}</p>}
        <div className="tf-actions">
          <button type="button" className="btn tf-ok" onClick={goWho}>Continue <IconArrowRight /></button>
          <button type="button" className="btn btn-ghost tf-back" onClick={() => { setQError(''); setPhase('intro'); }}><IconArrowLeft /> Back</button>
        </div>
      </form>}

      {phase === 'question' && q && <form className="tf-stage" key={cur} onSubmit={e => e.preventDefault()} noValidate>
        <p className="tf-eyebrow">{position} <span aria-hidden="true">→</span> {remaining}</p>
        <Question q={q} language={language} name={'q' + cur} value={resolved.values[cur]} onChange={v => set(cur, v)} autoFocus />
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
      <span>{data.interviewer ? `Field interview · ${data.interviewer}` : 'Field interview'}</span>
      <span>Powered by <a href="https://opensourcenet.com.ng" target="_blank" rel="noopener noreferrer">techtrends</a></span>
    </div>
  </div>;
}
