import { api } from './api';
// Preserve the legacy queue database to retain unsent interviews after rebranding.
const box = () => new Promise((ok, no) => { const r = indexedDB.open('fieldpulse', 1); r.onupgradeneeded = () => r.result.createObjectStore('q', { keyPath: 'uid' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const run = async (mode, fn) => { const db = await box(); return new Promise((ok, no) => { const t = db.transaction('q', mode), r = fn(t.objectStore('q')); t.oncomplete = () => {db.close();ok(r.result);}; t.onerror = () => {db.close();no(t.error);}; }); };
export const waiting = () => run('readonly', s => s.getAll());
export async function send(survey, body) {
  if (!body.interviewerId) throw new Error('Interview account is not available');
  const item = { ...body, uid: body.uid || crypto.randomUUID() };
  try { await api('interview/' + survey, item); return {queued:false}; }
  catch (e) { if (!(e instanceof TypeError)) throw e; await run('readwrite', s => s.put({ ...item, survey })); return {queued:true}; }
}
let busy = false;
export async function flush() {
  if (busy) return; busy = true;
  try {
    const me=await api('me');
    for (const { survey, ...item } of await waiting()) {
      // Never submit a previous user's or an unbound legacy queue under another identity.
      if(item.interviewerId!==me.id)continue;
      try { await api('interview/' + survey, item); await run('readwrite', s => s.delete(item.uid)); } catch {}
    }
  } finally { busy = false; }
}
