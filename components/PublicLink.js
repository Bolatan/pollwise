import {LANGUAGES} from '../lib/translations';
import { useEffect, useState, useRef } from 'react';
import { api } from '../lib/api';

export default function PublicLink({ id, revision }) {
  const [data,setData]=useState(null),[notice,setNotice]=useState(''),[translations,setTranslations]=useState([]),[error,setError]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
  const input=useRef(null);
  useEffect(()=>{let active=true;setData(null);setError('');setMessage('');if(id)api('public-link/'+id).then(d=>{if(active){setData(d);setNotice(d.consentText);setTranslations(d.consentTranslations||[]);}}).catch(e=>{if(active)setError(e.message);});return()=>{active=false;};},[id,revision]);
  const save=async (enabled,rotate=false)=>{
    setError('');setMessage('');setBusy(true);
    try{const d=await api('public-link/'+id,{enabled,rotate,consentText:notice,consentTranslations:translations},'PUT');setData(d);setNotice(d.consentText);setTranslations(d.consentTranslations||[]);setMessage(rotate?'New link created. The old link no longer works.':enabled?'Sharing settings saved.':'Public link disabled.');}
    catch(e){setError(e.message);}finally{setBusy(false);}
  };
  const url=data?.path&&typeof window!=='undefined'?window.location.origin+data.path:'';
  const copy=async()=>{try{await navigator.clipboard.writeText(url);setMessage('Link copied.');}catch{input.current?.select();setMessage('Select and copy the link.');}};
  return <section className="card" aria-labelledby="public-title" id="public-sharing">
    <div className="card-head"><div><h2 id="public-title">Self-service survey link</h2><p className="card-sub">Share with respondents by WhatsApp, email, social media or your website. Respondents do not need a FieldSense account.</p></div></div>
    {error&&<p className="error" role="alert">{error}</p>}{message&&<p role="status" className="notice">{message}</p>}
    {!data?<p role="status">{error?'Sharing settings unavailable.':'Loading sharing settings…'}</p>:<div className="form-stack">
      <p><strong>{data.enabled?(data.available?'Accepting responses':'Enabled · currently unavailable'):'Disabled'}</strong></p>
      {data.blockedReason&&<p className="notice">{data.blockedReason}</p>}
      {data.enabled&&!data.available&&!data.blockedReason&&<p className="notice">Check the survey dates, response limit, suspension or research project status (pilot/active).</p>}
      <label className="field"><span className="field-label">Respondent consent notice</span><textarea rows={4} maxLength={2000} value={notice} onChange={e=>setNotice(e.target.value)} disabled={busy}/></label>
      <details><summary>Translated consent notices</summary><p>Provide reviewed, complete translations of the same notice. Changing any translation increments the public consent version.</p>{translations.map((t,i)=><div className="form-stack" key={i}><label className="field">Language<select value={t.lang} onChange={e=>setTranslations(old=>old.map((x,j)=>i===j?{...x,lang:e.target.value}:x))}>{Object.entries(LANGUAGES).map(([k,v])=><option key={k} value={k} disabled={translations.some((x,j)=>j!==i&&x.lang===k)}>{v}</option>)}</select></label><textarea aria-label="Translated notice" value={t.text} maxLength={2000} onChange={e=>setTranslations(old=>old.map((x,j)=>i===j?{...x,text:e.target.value}:x))}/><button type="button" className="btn btn-outline btn-sm" onClick={()=>setTranslations(old=>old.filter((_,j)=>i!==j))}>Remove translation</button></div>)}<button type="button" className="btn btn-outline btn-sm" disabled={translations.length>=Object.keys(LANGUAGES).length} onClick={()=>setTranslations(old=>[...old,{lang:Object.keys(LANGUAGES).find(k=>!old.some(x=>x.lang===k)),text:''}])}>Add translation</button></details>
      <p className="field-hint">Explain the survey purpose, how answers will be used, who can access them and how respondents can contact you. Consent is always required for public responses.</p>
      {data.enabled&&<><label className="field"><span className="field-label">Shareable response link</span><input ref={input} readOnly value={url} onFocus={e=>e.target.select()}/></label>
      <div className="form-row"><button type="button" className="btn" onClick={copy} disabled={busy}>Copy link</button><a className="btn btn-outline" href={data.path} target="_blank" rel="noopener noreferrer">Open survey</a><a className="btn btn-outline" href={'https://wa.me/?text='+encodeURIComponent(url)} target="_blank" rel="noopener noreferrer">Share via WhatsApp</a><a className="btn btn-outline" href={'mailto:?subject='+encodeURIComponent('Please complete our survey')+'&body='+encodeURIComponent(url)}>Share via email</a></div>
      {data.legacy&&<p className="notice">This is a legacy link. Generate a new secure link when you are ready to replace previously distributed links.</p>}</>}
      <div className="form-row">
        <button type="button" className="btn" disabled={busy||!data.eligible||!notice.trim()} onClick={()=>save(true)}>{data.enabled?'Save consent notice':'Enable public link'}</button>
        {data.enabled&&<><button type="button" className="btn btn-outline" disabled={busy||!data.eligible} onClick={()=>{if(window.confirm('Replace the current link? Previously shared links will stop working.'))save(true,true);}}>Generate new link</button><button type="button" className="btn btn-outline" disabled={busy} onClick={()=>{if(window.confirm('Disable public responses? Existing responses will remain.'))save(false);}}>Disable link</button></>}
      </div>
      <p className="field-hint">Anyone with an enabled link can submit. No sign-in, respondent identity verification or guaranteed one-response-per-person restriction is provided.</p>
    </div>}
  </section>;
}
