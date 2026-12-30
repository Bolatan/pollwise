import {useEffect,useRef,useState} from 'react';
import {pluginResult} from '../lib/field-plugins';
// Fixed bridge in an opaque-origin iframe. The plugin only runs inside a
// disposable worker; it receives a manually entered field value, not app data.
const bridge=`<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; worker-src blob:; connect-src 'none'; img-src 'none'; media-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'"><script>
let started=false;
addEventListener('message',event=>{
 if(event.source!==parent||started||event.data?.type!=='run')return;
 started=true;const {code,input}=event.data;
 let worker,url;const send=(result)=>parent.postMessage(result,'*');
 try{
  url=URL.createObjectURL(new Blob(['"use strict";\\nconst plugin = ('+code+');\\nself.onmessage = async e => {try { const value = await plugin(e.data); self.postMessage({type:"result",value}); } catch { self.postMessage({type:"error"}); }};'],{type:'text/javascript'}));
  worker=new Worker(url);worker.onmessage=e=>{worker.terminate();URL.revokeObjectURL(url);send(e.data?.type==='result'&&typeof e.data.value==='string'&&e.data.value.length<=2000?{type:'result',value:e.data.value}:{type:'error'});};
  worker.onerror=()=>{worker.terminate();URL.revokeObjectURL(url);send({type:'error'});};worker.postMessage(input);
 }catch{if(url)URL.revokeObjectURL(url);send({type:'error'});}
});
parent.postMessage({type:'ready'},'*');
<\/script>`;
export default function ExecutableField({plugin,value,onChange,label}){
 const [input,setInput]=useState(''),[enabled,setEnabled]=useState(false),[running,setRunning]=useState(false),[candidate,setCandidate]=useState(null),[error,setError]=useState('');
 const frame=useRef(null),payload=useRef(null),timer=useRef(null);
 const stop=()=>{clearTimeout(timer.current);payload.current=null;setRunning(false);};
 useEffect(()=>{
  const listener=e=>{if(e.source!==frame.current?.contentWindow||e.origin!=='null'||!payload.current)return;
   if(e.data?.type==='ready'){frame.current.contentWindow.postMessage({type:'run',...payload.current},'*');return;}
   if(e.data?.type==='result'){try{setCandidate(pluginResult(e.data.value));}catch(err){setError(err.message);}stop();}
   else if(e.data?.type==='error'){setError('Plugin execution failed. Enter the answer manually.');stop();}
  };window.addEventListener('message',listener);
  return()=>{window.removeEventListener('message',listener);clearTimeout(timer.current);payload.current=null;};
 },[]);
 const run=()=>{setError('');setCandidate(null);payload.current={code:plugin.code,input};setRunning(true);timer.current=setTimeout(()=>{setError('Plugin timed out. Enter the answer manually.');stop();},3000);};
 return <fieldset className="form-stack"><legend>{label}</legend><label className="field">Answer<input value={value??''} maxLength={2000} onChange={e=>onChange(e.target.value)}/></label><details><summary>Optional field plugin · {plugin.id} {plugin.version}</summary><p>Runs isolated third-party code on text entered below. Do not enter unrelated or sensitive information. Check the result before using it.</p><label className="check"><input type="checkbox" checked={enabled} onChange={e=>{setEnabled(e.target.checked);if(!e.target.checked){stop();setInput('');setCandidate(null);}}}/>I agree to run this optional plugin on the text I enter.</label>{enabled&&<><label className="field">Plugin input<input value={input} maxLength={2000} disabled={running} onChange={e=>setInput(e.target.value)}/></label><button type="button" className="btn btn-outline" disabled={running} onClick={run}>{running?'Running…':'Run plugin'}</button>{running&&<><iframe title="Isolated field plugin" sandbox="allow-scripts" ref={frame} srcDoc={bridge} style={{display:'none'}}/><button type="button" className="btn btn-outline" onClick={stop}>Cancel</button></>}{candidate!==null&&<><output>{candidate}</output><button type="button" className="btn" onClick={()=>{onChange(candidate);setCandidate(null);}}>Use this answer</button></>}</>}{error&&<p role="alert">{error}</p>}</details></fieldset>;
}
