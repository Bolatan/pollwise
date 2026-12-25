import { useEffect, useState } from 'react';
import { flush, waiting } from '../lib/offline';
export default function Sync() {
  const [n, setN] = useState(0);
  useEffect(() => {
    const tick = async () => { try { if (navigator.onLine) await flush(); setN((await waiting()).length); } catch {} };
    tick(); const t = setInterval(tick, 5000); return () => clearInterval(t);
  }, []);
  return n ? <p role="status" style={{ position: 'fixed', bottom: 8, left: 8, zIndex: 50, padding: '8px 12px', background: '#f4a814', color: '#111', borderRadius: 8 }}>{n} interview(s) saved on this device, waiting to sync</p> : null;
}
