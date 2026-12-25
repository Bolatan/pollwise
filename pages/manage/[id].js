import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { api } from '../../lib/api';

export default function Manage() {
  const { query: { id }, isReady } = useRouter();
  const [data, setData] = useState(null), [message, setMessage] = useState('');
  const load = () => api('manage/' + id).then(setData).catch(e => setMessage(e.message));
  useEffect(() => { if (isReady) load(); }, [isReady, id]);
  if (!data) return <p>{message || 'Loading…'}</p>;
  const run = (path, method) => async e => {
    e.preventDefault(); setMessage('Working…');
    const body = e.target.tagName === 'FORM' ? Object.fromEntries(new FormData(e.target)) : {};
    if (body.opensAt) body.opensAt = new Date(body.opensAt).toISOString();
    try { const d = await api(`${path}/${id}`, body, method); setMessage(d.message || 'Saved'); await load(); } catch (x) { setMessage(x.message); }
  };
  const { survey, role, invites } = data;
  return <>
    <h1>{survey.title}</h1>
    <p role="status">{message}</p>
    <form onSubmit={run('surveys', 'PATCH')}>
      <label>Title<input name="title" defaultValue={survey.title} required /></label>
      <label>Response limit<input name="limit" type="number" min="1" defaultValue={survey.limit || ''} /></label>
      <input type="hidden" name="closesAt" value={survey.closesAt || ''} />
      <button>Save changes</button>
    </form>
    <h2>Branding and settings</h2>
    <form onSubmit={run('settings')}>
      <label>Brand colour<input name="color" placeholder="#00695c" defaultValue={survey.color || ''} /></label>
      <label>Logo address (https)<input name="logo" defaultValue={survey.logo || ''} /></label>
      <label>Thank-you message<input name="thanks" defaultValue={survey.thanks || ''} /></label>
      <label>Slack or Google Apps Script webhook<input name="webhook" defaultValue={survey.webhook || ''} /></label>
      <label className="row"><input name="once" type="checkbox" defaultChecked={survey.once} />One response per browser</label>
      <label className="row"><input name="identified" type="checkbox" defaultChecked={survey.identified} />Ask respondents for their name or email</label>
      <label>Opens on (optional)<input name="opensAt" type="datetime-local" defaultValue={survey.opensAt ? new Date(new Date(survey.opensAt) - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : ''} /></label>
      <button>Save settings</button>
    </form>
    <h2>Shared report</h2>
    <button className="quiet" onClick={run('sharelink')}>{survey.shareToken ? 'Remove report link' : 'Create report link'}</button>
    {survey.shareToken && <p><a href={`/report/${survey.shareToken}`}>{location.origin}/report/{survey.shareToken}</a></p>}
    <h2>Embed on a website</h2>
    <textarea readOnly aria-label="Embed code" value={`<iframe src="${location.origin}/s/${id}" title="Survey" width="100%" height="600"></iframe>`} />
    <h2>Invite respondents</h2>
    <form onSubmit={run('invite')}><label>Emails (up to 20)<textarea name="emails" required /></label><button>Send invitations</button></form>
    <button className="quiet" onClick={run('remind')}>Remind non-respondents</button>
    <ul>{invites.map(i => <li key={i._id}>{i.email}: {i.unsubscribed ? 'unsubscribed' : i.responded ? 'responded' : 'waiting'}</li>)}</ul>
    {role === 'owner' && <>
      <h2>Collaborators</h2>
      <form onSubmit={run('share')}>
        <label>Email<input name="email" type="email" required /></label>
        <label>Access<select name="role"><option value="viewer">Viewer</option><option value="editor">Editor</option><option value="none">Remove access</option></select></label>
        <button>Update access</button>
      </form>
      <ul>{survey.members.map(m => <li key={m.email}>{m.email}: {m.role}</li>)}</ul>
    </>}
  </>;
}
