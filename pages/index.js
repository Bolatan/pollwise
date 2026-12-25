import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import QRCode from 'qrcode';
import { api } from '../lib/api';
import { TEMPLATES } from '../lib/templates';
import Landing from '../components/Landing';
import Dashboard from '../components/Dashboard';

const blank = () => ({ text: '', type: 'text', options: '', rows: '', required: false, skipIf: '', skipTo: '' });
const noSkip = list => list.map(q => ({ ...q, skipIf: '', skipTo: '' }));
const split = text => [...new Set((text || '').split(',').map(o => o.trim()).filter(Boolean))];
const prepare = q => ({ ...q, skipTo: q.skipIf && q.skipTo !== '' ? Number(q.skipTo) : null, options: split(q.options), rows: split(q.rows) });

export default function Home({ signedIn }) {
  const router = useRouter();
  const [preview, setPreview] = useState(false), [drag, setDrag] = useState(null), [editing, setEditing] = useState(null);
  const [list, setList] = useState(null), [signedOut, setOut] = useState(signedIn === false), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [title, setTitle] = useState(''), [qs, setQs] = useState([blank()]);
  const [closesAt, setCloses] = useState(''), [limit, setLimit] = useState(''), [qr, setQr] = useState({});
  const move = i => { const next = [...qs]; [next[i - 1], next[i]] = [next[i], next[i - 1]]; setQs(noSkip(next)); };
  const drop = to => { if (drag === null || drag === to) return; const next = [...qs]; next.splice(to, 0, ...next.splice(drag, 1)); setQs(noSkip(next)); setDrag(null); };
  const load = () => api('surveys').then(d => { setList(d); setOut(false); }).catch(e => e.status === 401 ? setOut(true) : setError(e.message));
  useEffect(() => { load(); }, []);
  const run = fn => async e => { e?.preventDefault(); setError(''); try { await fn(e); } catch (x) { setError(x.message); } };
  const edit = (i, k, v) => setQs(qs.map((q, n) => n === i ? { ...q, [k]: v } : q));
  const resetBuilder = () => { setEditing(null); setTitle(''); setQs([blank()]); setCloses(''); setLimit(''); setPreview(false); };

  const sign = run(async e => {
    const f = new FormData(e.target);
    const action = e.nativeEvent.submitter.value;
    setNotice('');
    const d = await api(action, { email: f.get('email'), password: f.get('password'), code: f.get('code') });
    if (action === 'register') setNotice(d.message); else { await load(); router.replace(router.asPath); }
  });
  const create = run(async () => {
    if (editing) await api('questions/' + editing, { title, questions: qs.map(prepare) }, 'PUT');
    else await api('surveys', { title, limit: Number(limit) || null, closesAt: closesAt && new Date(closesAt).toISOString(), questions: qs.map(prepare) });
    resetBuilder();
    await load();
  });

  if (signedOut) return <Landing onSubmit={sign} error={error} notice={notice} />;
  if (!list) return <div className="page-loading"><p role="status">{error || 'Loading…'}</p></div>;

  const actions = {
    signOut: run(async () => { await api('logout', {}); setList(null); setOut(true); router.replace(router.asPath); }),
    duplicate: s => run(async () => { await api('duplicate/' + s._id, {}); await load(); }),
    edit: s => run(async () => {
      const { survey } = await api('manage/' + s._id);
      setEditing(s._id); setTitle(survey.title);
      setQs(survey.questions.map(q => ({ ...q, options: q.options.join(', '), rows: (q.rows || []).join(', '), skipIf: q.skipIf || '', skipTo: q.skipTo ?? '' })));
    }),
    archive: s => run(async () => { await api('archive/' + s._id, {}); await load(); }),
    copy: s => run(async () => {
      await navigator.clipboard.writeText(`${location.origin}/s/${s._id}`);
      setNotice('Survey link copied to your clipboard.');
      setTimeout(() => setNotice(''), 2500);
    }),
    showQr: s => run(async () => {
      if (qr[s._id]) return setQr({ ...qr, [s._id]: null });
      setQr({ ...qr, [s._id]: await QRCode.toDataURL(`${location.origin}/s/${s._id}`) });
    }),
    remove: s => run(async () => { if (confirm('Delete this survey and its responses?')) { await api('surveys/' + s._id, null, 'DELETE'); await load(); } })
  };

  const builder = {
    editing, title, setTitle, qs, preview, setPreview, setDrag, drop, move, edit, create, error,
    closesAt, setCloses, limit, setLimit,
    previewQuestions: qs.map(prepare),
    onAdd: () => setQs([...qs, blank()]),
    onRemove: i => setQs(noSkip(qs.filter((_, n) => n !== i))),
    onChangeType: (i, type) => setQs(qs.map((x, n) => n === i ? { ...x, type, skipIf: '', skipTo: '' } : x)),
    onTemplate: name => { setTitle(name); setQs(TEMPLATES[name].map(q => ({ ...q }))); },
    onCancel: resetBuilder
  };

  return <Dashboard list={list} qr={qr} notice={notice} actions={actions} builder={builder} />;
}
