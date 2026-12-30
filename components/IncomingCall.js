import {useEffect,useRef,useState} from 'react';
import {api} from '../lib/api';
export default function IncomingCall(){
 const device=useRef(null),call=useRef(null),generation=useRef(0);
 const [status,setStatus]=useState('Offline'),[error,setError]=useState(''),[enabled,setEnabled]=useState(false),[ringing,setRinging]=useState(false),[active,setActive]=useState(false),[muted,setMuted]=useState(false);
 const stop=()=>{generation.current++;const d=device.current;device.current=null;call.current=null;try{d?.disconnectAll();d?.destroy();}catch{};};
 useEffect(()=>()=>stop(),[]);
 const offline=()=>{stop();setEnabled(false);setRinging(false);setActive(false);setMuted(false);setStatus('Offline');};
 const listen=async()=>{
  const g=++generation.current;setEnabled(true);setStatus('Registering…');setError('');
  try{
   if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia)throw Error('HTTPS and microphone support required');
   const stream=await navigator.mediaDevices.getUserMedia({audio:true});stream.getTracks().forEach(t=>t.stop());
   const [{Device},{token}]=await Promise.all([import('@twilio/voice-sdk'),api('telephone/incoming/token')]);if(g!==generation.current)return;
   const d=new Device(token,{refreshTokenMs:30000,closeProtection:true});device.current=d;
   const fail=()=>{if(g===generation.current){offline();setError('Incoming service disconnected. Check configuration and try again.');}};
   d.on('error',fail);d.on('unregistered',fail);
   d.on('registered',()=>{if(g===generation.current)setStatus('Available for inbound calls');});
   d.on('tokenWillExpire',async()=>{try{const next=await api('telephone/incoming/token');if(g===generation.current)d.updateToken(next.token);}catch{fail();}});
   d.on('incoming',c=>{
    if(g!==generation.current||call.current){c.reject();return;}call.current=c;setRinging(true);setStatus('Incoming call');
    const done=()=>{if(g!==generation.current||call.current!==c)return;call.current=null;setActive(false);setRinging(false);setMuted(false);setStatus('Available for inbound calls');};
    c.on('accept',()=>{if(g===generation.current&&call.current===c){setRinging(false);setActive(true);setStatus('Connected');}});
    for(const event of ['cancel','disconnect','reject'])c.on(event,done);c.on('error',()=>{done();setError('Call failed');});
   });
   await d.register();
  }catch(e){if(g===generation.current){offline();setError(e.message||'Could not register');}}
 };
 return <section className="card form-stack"><h2>Incoming browser calls</h2><p>Stay on this page while available. An incoming caller is not automatically assigned to a survey. Verify identity and obtain consent before recording survey answers. Open an assigned interview in a separate tab to keep the call connected. No audio is recorded.</p><div className="form-row">{enabled?<button type="button" className="btn btn-outline" onClick={offline}>Go offline</button>:<button type="button" className="btn" onClick={listen}>Receive calls</button>}{ringing&&<><button type="button" className="btn" onClick={()=>{try{call.current?.accept();}catch{offline();setError('Could not accept call');}}}>Accept</button><button type="button" className="btn btn-outline" onClick={()=>call.current?.reject()}>Decline</button></>}{active&&<><button type="button" className="btn btn-outline" onClick={()=>{call.current?.mute(!muted);setMuted(!muted);}}>{muted?'Unmute':'Mute'}</button><button type="button" className="btn btn-outline" onClick={()=>call.current?.disconnect()}>Hang up</button></>}</div><p role="status">{status}</p>{error&&<p role="alert">{error}</p>}</section>;
}
