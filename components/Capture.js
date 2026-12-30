import { useEffect, useRef, useState } from 'react';
const asData = blob => new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); });

export default function Capture({ type, value, onChange }) {
  const [rec, setRec] = useState(false), [error, setError] = useState(''), recorder = useRef();
  const alive=useRef(true), streamRef=useRef(null),latest=useRef(onChange);latest.current=onChange;
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;if(recorder.current?.state==='recording')recorder.current.stop();streamRef.current?.getTracks().forEach(t=>t.stop());};},[]);
  const photo = async e => {
    const file = e.target.files[0]; if (!file) return;
    const img = await createImageBitmap(file), k = Math.min(1, 1024 / Math.max(img.width, img.height));
    const c = Object.assign(document.createElement('canvas'), { width: img.width * k, height: img.height * k });
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    if(alive.current)latest.current(c.toDataURL('image/jpeg', 0.7));
  };
  const video = type === 'video', live = useRef();
  const audio = async () => {
    if (rec) return recorder.current.stop();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: video && { width: 480, facingMode: 'environment' } }), parts = [];
      if(!alive.current){stream.getTracks().forEach(t=>t.stop());return;}streamRef.current=stream;
      if (video) { live.current.srcObject = stream; live.current.play(); }
      const r = recorder.current = new MediaRecorder(stream, { audioBitsPerSecond: 16000, videoBitsPerSecond: 200000 });
      r.ondataavailable = e => parts.push(e.data);
      r.onstop = async () => { clearTimeout(limit); if(alive.current)setRec(false); stream.getTracks().forEach(t => t.stop()); const data=await asData(new Blob(parts, { type: r.mimeType }));if(alive.current)latest.current(data); };
      const limit = setTimeout(() => r.state === 'recording' && r.stop(), video ? 45000 : 120000);
      r.start(); setRec(true);
    } catch { setError(video ? 'Camera or microphone is not available' : 'Microphone is not available'); }
  };
  const attach = async e => {
    const file = e.target.files[0]; setError('');
    if (!file) return;
    if (file.size > 2e6) return setError('The file must be under 2 MB');
    const data=await asData(file);if(alive.current)latest.current(data);
  };
  if (type === 'file') return <div><input type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,image/png,image/jpeg" onChange={attach} />{value && <p>File attached</p>}{error && <p role="alert">{error}</p>}</div>;
  return <div>
    <p className="tf-hint">Ask the respondent’s permission first.</p>
    {type === 'photo' ? <input type="file" accept="image/*" capture="environment" onChange={photo} />
      : <button type="button" className="btn" onClick={audio}>{rec ? 'Stop recording' : video ? 'Record video (up to 45 seconds)' : 'Record (up to 2 minutes)'}</button>}
    {value && (type === 'photo' ? <img src={value} alt="Captured" style={{ maxWidth: 200, display: 'block' }} /> : video ? <video controls src={value} style={{ maxWidth: 240 }} /> : <audio controls src={value} />)}
    {video && <video ref={live} muted playsInline style={{ display: rec ? 'block' : 'none', maxWidth: 240 }} />}
    {error && <p role="alert">{error}</p>}
  </div>;
}
