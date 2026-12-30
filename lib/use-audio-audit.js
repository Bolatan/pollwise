import {useEffect,useRef,useState} from 'react';
// Memory-only recording; never persisted into draft or legacy offline queues.
export function useAudioAudit(){
 const ref=useRef(null),generation=useRef(0),[status,setStatus]=useState(''),[data,setData]=useState('');
 const discard=()=>{generation.current++;const r=ref.current;ref.current=null;if(r){clearTimeout(r.timer);if(r.recorder?.state==='recording')r.recorder.stop();r.stream?.getTracks().forEach(t=>t.stop());}setData('');setStatus('');};
 const stop=()=>{const r=ref.current;if(r?.recorder?.state==='recording'){clearTimeout(r.timer);r.recorder.stop();r.stream.getTracks().forEach(t=>t.stop());setStatus('Preparing recording…');}};
 const start=async(seconds=20)=>{discard();const g=generation.current;setStatus('Waiting for microphone permission…');let stream;try{
 if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==='undefined')throw Error('Microphone unavailable');
 stream=await navigator.mediaDevices.getUserMedia({audio:true});if(g!==generation.current){stream.getTracks().forEach(t=>t.stop());return;}
 const mime=['audio/webm;codecs=opus','audio/ogg;codecs=opus','audio/mp4'].find(x=>MediaRecorder.isTypeSupported(x));
 if(!mime)throw Error('Supported recording format unavailable');
 const recorder=new MediaRecorder(stream,{mimeType:mime,audioBitsPerSecond:32000}),chunks=[];
 recorder.ondataavailable=e=>{if(e.data.size&&g===generation.current)chunks.push(e.data);};
 recorder.onstop=()=>{stream.getTracks().forEach(t=>t.stop());if(g!==generation.current)return;const blob=new Blob(chunks,{type:mime});const reader=new FileReader();reader.onload=()=>{if(g===generation.current){const v=String(reader.result);if(v.length<2e6&&blob.size){setData(v);setStatus('Audio audit ready to submit');}else setStatus('Recording unavailable; continue without audio.');}};reader.onerror=()=>{if(g===generation.current)setStatus('Recording unavailable; continue without audio.');};reader.readAsDataURL(blob);};
 recorder.onerror=()=>{if(g===generation.current){discard();setStatus('Recording unavailable; continue without audio.');}};
 const duration=Math.min(60,Math.max(5,Number(seconds)||20));ref.current={stream,recorder,timer:setTimeout(stop,duration*1000)};recorder.start();setStatus('Recording consented audio (maximum '+duration+' seconds)');
 }catch(e){stream?.getTracks().forEach(t=>t.stop());if(g===generation.current)setStatus('Microphone unavailable; continue without audio.');}};
 useEffect(()=>()=>{generation.current++;const r=ref.current;if(r){clearTimeout(r.timer);if(r.recorder?.state==='recording')r.recorder.stop();r.stream?.getTracks().forEach(t=>t.stop());}},[]);
 return {start,stop,discard,status,data};
}
