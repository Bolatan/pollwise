import { useEffect, useState } from 'react';
import { flush, waiting } from '../lib/offline';
export default function Sync({me}) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const tick = async () => { try { if(!me?.id){setN(0);return;} if (navigator.onLine) await flush(); setN((await waiting()).filter(x=>x.interviewerId===me.id).length); } catch {setN(0);} };
    tick(); const t = setInterval(tick, 5000); return () => clearInterval(t);
  }, [me?.id]);
  return n ? <p role="status" style={{ position: 'fixed', bottom: 8, left: 8, zIndex: 50, padding: '8px 12px', background: '#f4a814', color: '#111', borderRadius: 0 }}>{n} interview(s) saved on this device, waiting to sync</p> : null;
}
