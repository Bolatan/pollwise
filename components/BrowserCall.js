import {useEffect,useRef,useState} from 'react';
import {api} from '../lib/api';
export default function BrowserCall({taskId}){
 const [consent,setConsent]=useState(false),[status,setStatus]=useState('Idle'),[error,setError]=useState(''),[active,setActive]=useState(false),[muted,setMuted]=useState(false);
 const device=useRef(null),call=useRef(null),generation=useRef(0),busy=useRef(false);
 const cleanup=()=>{generation.current++;busy.current=false;const d=device.current;device.current=null;call.current=null;try{d?.disconnectAll();d?.destroy();}catch{}};
 useEffect(()=>()=>cleanup(),[taskId]);
 const end=()=>{cleanup();setActive(false);setMuted(false);setStatus('Ended');setConsent(false);};
 async function dial(){
  if(!consent||busy.current)return;
  busy.current=true;const g=++generation.current;setActive(true);setStatus('Preparing microphone…');setError('');
  try{
   if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia)throw Error('Browser calling requires HTTPS and microphone support');
   // Confirm permission before requesting a chargeable one-time grant.
   const stream=await navigator.mediaDevices.getUserMedia({audio:true});stream.getTracks().forEach(t=>t.stop());
   if(g!==generation.current)return;
   const [{Device},credentials]=await Promise.all([import('@twilio/voice-sdk'),api('telephone/'+taskId+'/webrtc',{authorizedContact:true})]);
   if(g!==generation.current)return;
   const d=new Device(credentials.token,{closeProtection:true});device.current=d;
   const fail=()=>{if(g!==generation.current)return;setError('Browser call failed. Check microphone, network or provider status before retrying.');end();};
   d.on('error',fail);setStatus('Connecting…');
   const c=await d.connect({params:{grant:credentials.grant}});if(g!==generation.current){c.disconnect();return;}call.current=c;
   c.on('ringing',()=>{if(g===generation.current)setStatus('Ringing…');});
   c.on('accept',()=>{if(g===generation.current)setStatus('Browser audio connected');});
   c.on('disconnect',()=>{if(g===generation.current)end();});c.on('cancel',()=>{if(g===generation.current)end();});c.on('reject',()=>{if(g===generation.current)end();});c.on('error',fail);
   setStatus(c.status()==='open'?'Browser audio connected':'Connecting…');
  }catch(e){if(g===generation.current){setError(e.message||'Unable to connect');end();}}
 }
 return <section className="card form-stack"><h3>Browser telephone call</h3><p>Use your microphone and speakers to reach the assigned contact through Twilio. No recording. Provider charges may apply.</p><label className="check"><input type="checkbox" checked={consent} disabled={active} onChange={e=>setConsent(e.target.checked)}/>I confirm authorisation to contact this respondent.</label><div className="form-row"><button type="button" className="btn" disabled={!consent||active} onClick={dial}>Call in browser</button>{active&&<><button type="button" className="btn btn-outline" onClick={()=>{const c=call.current;if(c){c.mute(!muted);setMuted(!muted);}}}>{muted?'Unmute':'Mute'}</button><button type="button" className="btn btn-outline" onClick={end}>Hang up</button></>}</div><p role="status">{status}</p>{error&&<p role="alert">{error}</p>}</section>;
}
