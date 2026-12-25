import { useRef, useState } from 'react';
const asData = blob => new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); });

export default function Capture({ type, value, onChange }) {
  const [rec, setRec] = useState(false), [error, setError] = useState(''), recorder = useRef();
  const photo = async e => {
    const file = e.target.files[0]; if (!file) return;
    const img = await createImageBitmap(file), k = Math.min(1, 1024 / Math.max(img.width, img.height));
    const c = Object.assign(document.createElement('canvas'), { width: img.width * k, height: img.height * k });
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    onChange(c.toDataURL('image/jpeg', 0.7));
  };
  const audio = async () => {
    if (rec) return recorder.current.stop();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true }), parts = [];
      const r = recorder.current = new MediaRecorder(stream, { audioBitsPerSecond: 16000 });
      r.ondataavailable = e => parts.push(e.data);
      r.onstop = async () => { clearTimeout(limit); setRec(false); stream.getTracks().forEach(t => t.stop()); onChange(await asData(new Blob(parts, { type: r.mimeType }))); };
      const limit = setTimeout(() => r.state === 'recording' && r.stop(), 120000);
      r.start(); setRec(true);
    } catch { setError('Microphone is not available'); }
  };
  return <div>
    <p className="tf-hint">Ask the respondent’s permission first.</p>
    {type === 'photo' ? <input type="file" accept="image/*" capture="environment" onChange={photo} />
      : <button type="button" className="btn" onClick={audio}>{rec ? 'Stop recording' : 'Record (up to 2 minutes)'}</button>}
    {value && (type === 'photo' ? <img src={value} alt="Captured" style={{ maxWidth: 200, display: 'block' }} /> : <audio controls src={value} />)}
    {error && <p role="alert">{error}</p>}
  </div>;
}
