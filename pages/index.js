import { useEffect, useState } from 'react';
import Link from 'next/link';
import QRCode from 'qrcode';
import { api } from '../lib/api';
import { TEMPLATES } from '../lib/templates';
import { isAdmin } from '../lib/roles';
import Landing from '../components/Landing';
import Dashboard from '../components/Dashboard';
import AgentPortal from '../components/AgentPortal';
import ClientPortal from '../components/ClientPortal';

const blank = () => ({ text: '', type: 'text', options: '', rows: '', required: false, skipIf: '', skipTo: '' });
const noSkip = list => list.map(q => ({ ...q, skipIf: '', skipTo: '' }));
const split = text => [...new Set((text || '').split(',').map(o => o.trim()).filter(Boolean))];
const prepare = q => ({ ...q, skipTo: q.skipIf && q.skipTo !== '' ? Number(q.skipTo) : null, options: split(q.options), rows: split(q.rows) });

export default function Home({ signedIn }) {
  const [bank,setBank]=useState([]);
  const [preview, setPreview] = useState(false), [drag, setDrag] = useState(null), [editing, setEditing] = useState(null);
  const [me, setMe] = useState(null), [list, setList] = useState(null), [clients, setClients] = useState([]);
  const [signedOut, setOut] = useState(signedIn === false), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [title, setTitle] = useState(''), [qs, setQs] = useState([blank()]), [client, setClient] = useState('');
  const [closesAt, setCloses] = useState(''), [limit, setLimit] = useState(''), [qr, setQr] = useState({});
  const move = i => { const next = [...qs]; [next[i - 1], next[i]] = [next[i], next[i - 1]]; setQs(noSkip(next)); };
  const drop = to => { if (drag === null || drag === to) return; const next = [...qs]; next.splice(to, 0, ...next.splice(drag, 1)); setQs(noSkip(next)); setDrag(null); };
  const load = async () => {
    try {
      const profile = await api('me');
      const [surveys, clientList] = await Promise.all([api('surveys'), isAdmin(profile) ? api('clients') : Promise.resolve([])]);
      if(isAdmin(profile))api('research/design').then(d=>setBank(d.bank)).catch(()=>{});
      setMe(profile); setList(surveys); setClients(clientList); setOut(false);
    } catch (e) {
      if (e.status === 401) setOut(true); else setError(e.message);
    }
  };
  useEffect(() => { load(); }, []);
  const run = fn => async e => { e?.preventDefault(); setError(''); try { await fn(e); } catch (x) { setError(x.message); } };
  const edit = (i, k, v) => setQs(qs.map((q, n) => n === i ? { ...q, [k]: v } : q));
  const resetBuilder = () => { setEditing(null); setTitle(''); setQs([blank()]); setClient(''); setCloses(''); setLimit(''); setPreview(false); };

  const sign = run(async e => {
    const f = new FormData(e.target);
    setNotice('');
    await api('login', { email: f.get('email'), password: f.get('password'), code: f.get('code') });
    let next = '/';
    try {
      const saved = sessionStorage.getItem('pw-next');
      sessionStorage.removeItem('pw-next');
      if (saved && saved.startsWith('/') && !saved.startsWith('//')) next = saved;
    } catch {}
    location.assign(next);
  });
  const create = run(async () => {
    const payload = { title, client: client || null, limit: Number(limit) || null, closesAt: closesAt && new Date(closesAt).toISOString(), questions: qs.map(prepare) };
    if (editing) await api('questions/' + editing, payload, 'PUT');
    else await api('surveys', payload);
    resetBuilder();
    await load();
  });

  if (signedOut) return <Landing onSubmit={sign} error={error} notice={notice} />;
  if (!me || !list) return <div className="page-loading"><p role="status">{error || 'Loading…'}</p></div>;

  const actions = {
    signOut: run(async () => { await api('logout', {}); location.assign('/'); }),
    duplicate: s => run(async () => { await api('duplicate/' + s._id, {}); await load(); }),
    edit: s => run(async () => {
      const { survey } = await api('manage/' + s._id);
      setEditing(s._id); setTitle(survey.title); setClient(survey.client || '');
      setQs(survey.questions.map(q => ({ ...q, options: q.options.join(', '), rows: (q.rows || []).join(', '), skipIf: q.skipIf || '', skipTo: q.skipTo ?? '' })));
    }),
    archive: s => run(async () => { await api('archive/' + s._id, {}); await load(); }),
    copy: s => run(async () => {
      await navigator.clipboard.writeText(`${location.origin}/s/${s._id}`);
      setNotice('Interview link copied to your clipboard.');
      setTimeout(() => setNotice(''), 2500);
    }),
    showQr: s => run(async () => {
      if (qr[s._id]) return setQr({ ...qr, [s._id]: null });
      setQr({ ...qr, [s._id]: await QRCode.toDataURL(`${location.origin}/s/${s._id}`) });
    }),
    remove: s => run(async () => { if (confirm('Delete this survey and its responses?')) { await api('surveys/' + s._id, null, 'DELETE'); await load(); } })
  };

  const builder = {
    bank, onBank: q=>setQs([...qs,{...blank(),text:q.text,type:q.type,options:(q.options||[]).join(', ')}]), editing, title, setTitle, qs, preview, setPreview, setDrag, drop, move, edit, create, error,
    closesAt, setCloses, limit, setLimit, client, setClient,
    previewQuestions: qs.map(prepare),
    onAdd: () => setQs([...qs, blank()]),
    onRemove: i => setQs(noSkip(qs.filter((_, n) => n !== i))),
    onChangeType: (i, type) => setQs(qs.map((x, n) => n === i ? { ...x, type, skipIf: '', skipTo: '' } : x)),
    onTemplate: name => { if (name === 'blank') return resetBuilder(); setTitle(name); setQs(TEMPLATES[name].map(q => ({ ...q }))); },
    onCancel: resetBuilder
  };

  if (me.role === 'field-agent') return <AgentPortal me={me} surveys={list} actions={actions} notice={notice} />;
  if (me.role === 'client') return <ClientPortal me={me} surveys={list} actions={actions} notice={notice} />;
  if (!isAdmin(me)) return <div className="page"><h1>Welcome, {me.name||me.email}</h1><Link className="btn" href="/research">Open research workspace</Link></div>;
  return <Dashboard me={me} list={list} clients={clients} qr={qr} notice={notice} actions={actions} builder={builder} />;
}
