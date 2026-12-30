import {LANGUAGES} from '../../lib/translations';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/router';
import Head from 'next/head';
import Question from '../../components/Question';
import LanguageSelect from '../../components/LanguageSelect';
import { resolveAnswers } from '../../lib/logic';
import { checkAnswers } from '../../lib/public-survey';

export default function PublicSurvey() {
  const { query:{id},isReady }=useRouter();
  const [data,setData]=useState(null),[values,setValues]=useState([]),[consent,setConsent]=useState(false),[started,setStarted]=useState(false),[error,setError]=useState(''),[busy,setBusy]=useState(false),[done,setDone]=useState(false);
  const [language,setLanguage]=useState('en'),[consentLanguage,setConsentLanguage]=useState('en');
  const submission=useRef(null),inFlight=useRef(false),startTime=useRef(null);
  const call=async options=>{
    const res=await fetch('/api/public/'+encodeURIComponent(id),{cache:'no-store',...options});
    const d=await res.json().catch(()=>({}));
    if(!res.ok)throw Object.assign(Error(d.error||'Something went wrong. Please try again.'),{status:res.status});
    return d;
  };
  useEffect(()=>{if(!isReady||typeof id!=='string')return;let active=true;setData(null);setValues([]);setConsent(false);setConsentLanguage('en');setStarted(false);setDone(false);setError('');submission.current=null;startTime.current=null;call().then(d=>{if(active)setData(d);}).catch(e=>{if(active)setError(e.message);});return()=>{active=false;};},[id,isReady]);
  const begin=()=>{if(!consent)return;startTime.current=Date.now();setStarted(true);setError('');};
  const withdraw=()=>{setValues([]);setConsent(false);setStarted(false);setError('');submission.current=null;startTime.current=null;};
  const submit=async e=>{
    e.preventDefault();if(inFlight.current||!consent||!started)return;
    const checked=checkAnswers(data.questions,values);
    if(checked.error){setError(checked.error);return;}
    inFlight.current=true;setError('');setBusy(true);
    try{
      submission.current ||= crypto.randomUUID();
      await call({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({values,consent:true,version:data.version,consentVersion:data.consentVersion,consentLanguage,submissionId:submission.current,duration:Math.round((Date.now()-startTime.current)/1000)})});
      setDone(true);setValues([]);
    }catch(e){setError(e.message+(e.status?'':' Please retry when you have an internet connection.'));}
    finally{inFlight.current=false;setBusy(false);}
  };
  const box=children=><div className="tf-fallback public-survey"><Head><title>{data?.title||'Survey'} | FieldSense</title><meta name="robots" content="noindex,nofollow"/><meta name="referrer" content="no-referrer"/></Head><div className="tf-fallback-card public-survey-card">{children}</div></div>;
  if(!data)return box(<p role={error?'alert':'status'}>{error||'Loading survey…'}</p>);
  if(done)return box(<><p className="tf-eyebrow">Response received</p><h1 className="tf-title">{data.thanks||'Thank you for your response.'}</h1><p>Your answers have been submitted successfully.</p></>);
  const title=<><p className="tf-eyebrow">FieldSense · Self-service survey</p><h1 className="tf-title">{data.title}</h1>{data.description&&<p>{data.description}</p>}</>;
  if(!started)return box(<>{title}<section className="form-stack"><h2>Before you begin</h2>{data.consentTranslations?.length>0&&<label className="field">Consent notice language<select value={consentLanguage} onChange={e=>{setConsentLanguage(e.target.value);setConsent(false);setLanguage(e.target.value);}}><option value="en">English / original</option>{data.consentTranslations.map(t=><option key={t.lang} value={t.lang}>{LANGUAGES[t.lang]}</option>)}</select></label>}<p style={{whiteSpace:'pre-wrap'}}>{consentLanguage==='en'?data.consentText:data.consentTranslations.find(t=>t.lang===consentLanguage)?.text}</p><p>Participation is voluntary. No account is required. Your answers and survey completion time will only be submitted when you select Submit response.</p><label className="check"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/><span>I have read the consent notice and voluntarily agree to participate.</span></label><button type="button" className="btn" disabled={!consent} onClick={begin}>Begin survey</button></section></>);
  const resolved=resolveAnswers(data.questions,values),shown=resolved.shown;
  return box(<form onSubmit={submit} className="form-stack">
    {title}<LanguageSelect questions={data.questions} language={language} onChange={setLanguage}/><p className="field-hint">Questions marked * are required. {shown.filter(Boolean).length} questions currently shown.</p>
    {data.questions.map((q,i)=>shown[i]&&<section key={i} className="public-question"><Question q={q} language={language} name={'q'+i} value={resolved.values[i]} onChange={v=>{if(busy)return;setValues(old=>{const next=[...old];next[i]=v;return next;});setError('');}}/></section>)}
    {error&&<p className="error" role="alert">{error}</p>}
    <div className="form-row"><button className="btn" disabled={busy}>{busy?'Submitting…':'Submit response'}</button><button type="button" className="btn btn-outline" disabled={busy} onClick={withdraw}>Withdraw consent and clear answers</button></div>
    <p className="field-hint">An internet connection is needed to submit. Do not close this page until you see confirmation.</p>
  </form>);
}
