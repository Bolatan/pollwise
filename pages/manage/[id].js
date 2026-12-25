import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import { api } from '../../lib/api';

export default function Manage() {
  const { query: { id }, isReady } = useRouter();
  const [data, setData] = useState(null), [message, setMessage] = useState('');
  const load = () => api('manage/' + id).then(setData).catch(e => setMessage(e.message));
  useEffect(() => { if (isReady) load(); }, [isReady, id]);
  if (!data) return <div className="page-loading"><p role="status">{message || 'Loading…'}</p></div>;
  const run = (path, method) => async e => {
    e.preventDefault(); setMessage('Working…');
    const body = e.target.tagName === 'FORM' ? Object.fromEntries(new FormData(e.target)) : {};
    if (body.opensAt) body.opensAt = new Date(body.opensAt).toISOString();
    try { const d = await api(`${path}/${id}`, body, method); setMessage(d.message || 'Saved'); await load(); } catch (x) { setMessage(x.message); }
  };
  const { survey, role, invites } = data;
  return <div className="page page-narrow">
    <Link className="back-link" href="/">← All surveys</Link>
    <header className="page-head">
      <div>
        <p className="eyebrow">Manage survey</p>
        <h1>{survey.title}</h1>
      </div>
      <div className="page-actions">
        <Link href={`/s/${id}`} className="btn btn-sm">Open survey</Link>
        <Link href={`/s/${id}?results=1`} className="btn btn-outline btn-sm">View results</Link>
      </div>
    </header>
    {message && <p role="status" className="notice">{message}</p>}
    <div className="stack mt-md">
      <section className="card" aria-labelledby="settings-title">
        <div className="card-head">
          <div>
            <h2 id="settings-title">Survey settings</h2>
            <p className="card-sub">Rename the survey or cap how many people can respond.</p>
          </div>
        </div>
        <form onSubmit={run('surveys', 'PATCH')} className="form-stack">
          <div className="field-grid">
            <label className="field"><span className="field-label">Title</span><input name="title" defaultValue={survey.title} required /></label>
            <label className="field"><span className="field-label">Response limit <span className="field-hint">(optional)</span></span><input name="limit" type="number" min="1" defaultValue={survey.limit || ''} /></label>
          </div>
          <input type="hidden" name="closesAt" value={survey.closesAt || ''} />
          <div className="form-row"><button className="btn">Save changes</button></div>
        </form>
      </section>

      <section className="card" aria-labelledby="branding-title">
        <div className="card-head">
          <div>
            <h2 id="branding-title">Branding and settings</h2>
            <p className="card-sub">Colour, logo, thank-you message, webhooks and response rules.</p>
          </div>
        </div>
        <form onSubmit={run('settings')} className="form-stack">
          <div className="field-grid">
            <label className="field"><span className="field-label">Brand colour</span><input name="color" placeholder="#00695c" defaultValue={survey.color || ''} /></label>
            <label className="field"><span className="field-label">Logo address (https)</span><input name="logo" defaultValue={survey.logo || ''} placeholder="https://…" /></label>
          </div>
          <label className="field"><span className="field-label">Thank-you message</span><input name="thanks" defaultValue={survey.thanks || ''} placeholder="Thank you. Your response was recorded." /></label>
          <label className="field"><span className="field-label">Slack or Google Apps Script webhook</span><input name="webhook" defaultValue={survey.webhook || ''} /></label>
          <div className="stack-tight">
            <label className="check"><input name="once" type="checkbox" defaultChecked={survey.once} /><span>One response per browser</span></label>
            <label className="check"><input name="identified" type="checkbox" defaultChecked={survey.identified} /><span>Ask respondents for their name or email</span></label>
          </div>
          <div className="field-grid">
            <label className="field"><span className="field-label">Opens on <span className="field-hint">(optional)</span></span>
              <input name="opensAt" type="datetime-local" defaultValue={survey.opensAt ? new Date(new Date(survey.opensAt) - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : ''} /></label>
          </div>
          <div className="form-row"><button className="btn">Save settings</button></div>
        </form>
      </section>

      <section className="card" aria-labelledby="sharing-title">
        <div className="card-head">
          <div>
            <h2 id="sharing-title">Sharing and embedding</h2>
            <p className="card-sub">Send a read-only report link, or embed the survey on your own site.</p>
          </div>
        </div>
        <div className="form-stack">
          <div className="form-row">
            <button type="button" className="btn btn-outline btn-sm" onClick={run('sharelink')}>{survey.shareToken ? 'Remove report link' : 'Create report link'}</button>
          </div>
          {survey.shareToken && <p className="copy-box"><a href={`/report/${survey.shareToken}`}>{location.origin}/report/{survey.shareToken}</a></p>}
          <label className="field"><span className="field-label">Embed code</span>
            <textarea className="code-box" readOnly aria-label="Embed code" value={`<iframe src="${location.origin}/s/${id}" title="Survey" width="100%" height="600"></iframe>`} /></label>
        </div>
      </section>

      <section className="card" aria-labelledby="invite-title">
        <div className="card-head">
          <div>
            <h2 id="invite-title">Invite respondents</h2>
            <p className="card-sub">Email up to 20 people at a time, and nudge the ones who have not replied yet.</p>
          </div>
        </div>
        <form onSubmit={run('invite')} className="form-stack">
          <label className="field"><span className="field-label">Emails <span className="field-hint">(up to 20)</span></span><textarea name="emails" required placeholder="ada@example.com, tunde@example.com" /></label>
          <div className="form-row">
            <button className="btn">Send invitations</button>
            <button type="button" className="btn btn-outline" onClick={run('remind')}>Remind non-respondents</button>
          </div>
        </form>
        {invites.length > 0 && <ul className="list-plain mt-sm">{invites.map(i => <li key={i._id}>
          <span>{i.email}</span>
          <span className="pill">{i.unsubscribed ? 'unsubscribed' : i.responded ? 'responded' : 'waiting'}</span>
        </li>)}</ul>}
      </section>

      {role === 'owner' && <section className="card" aria-labelledby="collab-title">
        <div className="card-head">
          <div>
            <h2 id="collab-title">Collaborators</h2>
            <p className="card-sub">Give teammates viewer or editor access, or remove someone.</p>
          </div>
        </div>
        <form onSubmit={run('share')} className="form-stack">
          <div className="field-grid">
            <label className="field"><span className="field-label">Email</span><input name="email" type="email" required /></label>
            <label className="field"><span className="field-label">Access</span>
              <select name="role"><option value="viewer">Viewer</option><option value="editor">Editor</option><option value="none">Remove access</option></select></label>
          </div>
          <div className="form-row"><button className="btn">Update access</button></div>
        </form>
        {survey.members.length > 0 && <ul className="list-plain mt-sm">{survey.members.map(m => <li key={m.email}>
          <span>{m.email}</span>
          <span className="pill">{m.role}</span>
        </li>)}</ul>}
      </section>}
    </div>
  </div>;
}
