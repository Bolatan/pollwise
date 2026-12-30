import PublicLink from '../../components/PublicLink';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import { api } from '../../lib/api';

const localInput = d => d ? new Date(new Date(d) - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : '';

export default function Manage() {
  const { query: { id }, isReady } = useRouter();
  const [data, setData] = useState(null), [companies, setCompanies] = useState([]), [message, setMessage] = useState('');
  const load = () => api('manage/' + id).then(setData).catch(e => setMessage(e.message));
  useEffect(() => { if (isReady) { load(); api('companies').then(setCompanies).catch(() => {}); } }, [isReady, id]);
  if (!data) return <div className="page-loading"><p role="status">{message || 'Loading…'}</p></div>;
  const run = (path, method) => async e => {
    e.preventDefault(); setMessage('Working…');
    const body = e.target.tagName === 'FORM' ? Object.fromEntries(new FormData(e.target)) : {};
    if (path === 'surveys' && companies.length) body.companies = new FormData(e.target).getAll('companies');
    if (body.opensAt) body.opensAt = new Date(body.opensAt).toISOString();
    try { const d = await api(`${path}/${id}`, body, method); setMessage(d.message || 'Saved'); await load(); } catch (x) { setMessage(x.message); }
  };
  const { survey } = data;
  return <div className="page page-narrow">
    <Link className="back-link" href="/">← Survey workspace</Link>
    <header className="page-head">
      <div>
        <p className="eyebrow">Manage survey</p>
        <h1>{survey.title}</h1>
      </div>
      <div className="page-actions">
        <Link href={`/s/${id}`} className="btn btn-sm">Start interview</Link>
        <Link href={`/s/${id}?results=1`} className="btn btn-outline btn-sm">View results</Link>
      </div>
    </header>
    {message && <p role="status" className="notice">{message}</p>}
    <div className="stack mt-md">
      <section className="card" aria-labelledby="settings-title">
        <div className="card-head">
          <div>
            <h2 id="settings-title">Survey settings</h2>
            <p className="card-sub">Rename the study, cap how many interviews it accepts, and choose the corporate client it is conducted for.</p>
          </div>
        </div>
        <form onSubmit={run('surveys', 'PATCH')} className="form-stack">
          <div className="field-grid">
            <label className="field"><span className="field-label">Title</span><input name="title" defaultValue={survey.title} required /></label>
            <label className="field"><span className="field-label">Response limit <span className="field-hint">(optional)</span></span><input name="limit" type="number" min="1" defaultValue={survey.limit || ''} /></label>
          </div>
          <fieldset><legend>Conducted on behalf of (companies)</legend>
            {!companies.length && <p>Add companies under Accounts &amp; moderation.</p>}
            {companies.map(c => <label key={c._id} style={{ display: 'block' }}><input type="checkbox" name="companies" value={c._id} defaultChecked={(survey.companies || []).includes(c._id)} /> {c.name}</label>)}
          </fieldset>
          <label className="field">Description<textarea name="description" maxLength="1000" defaultValue={survey.description || ''} /></label>
          <input type="hidden" name="closesAt" value={survey.closesAt || ''} />
          <div className="form-row"><button className="btn">Save changes</button></div>
        </form>
      </section>

      <section className="card" aria-labelledby="branding-title">
        <div className="card-head">
          <div>
            <h2 id="branding-title">Branding and interview settings</h2>
            <p className="card-sub">Colour, logo, thank-you message, webhooks and response rules.</p>
          </div>
        </div>
        <form onSubmit={run('settings')} className="form-stack">
          <div className="field-grid">
            <label className="field"><span className="field-label">Brand colour</span><input name="color" placeholder="#00695c" defaultValue={survey.color || ''} /></label>
            <label className="field"><span className="field-label">Logo (PNG or JPEG under 350 KB)</span>
            <input type="file" accept="image/png,image/jpeg" onChange={e => { const file = e.target.files[0], hidden = e.target.form.elements.logo; if (!file) return; const r = new FileReader(); r.onload = () => { hidden.value = r.result; setMessage('Logo ready. Save settings to apply.'); }; r.readAsDataURL(file); }} />
            <input type="hidden" name="logo" defaultValue={survey.logo || ''} />
            {survey.logo && <img src={survey.logo} alt="Current logo" style={{ maxWidth: 140 }} />}
          </label>
          </div>
          <label className="field"><span className="field-label">Thank-you message</span><input name="thanks" defaultValue={survey.thanks || ''} placeholder="Thank you. The response was recorded." /></label>
          <label className="field"><span className="field-label">Slack or Google Apps Script webhook</span><input name="webhook" defaultValue={survey.webhook || ''} /></label>
          <div className="stack-tight">
            <label className="check"><input name="identified" type="checkbox" defaultChecked={survey.identified} /><span>Ask for the respondent&apos;s name or email during the interview</span></label>
          </div>
          <div className="field-grid">
            <label className="field"><span className="field-label">Opens on <span className="field-hint">(optional)</span></span>
              <input name="opensAt" type="datetime-local" defaultValue={localInput(survey.opensAt)} /></label>
          </div>
          <div className="form-row"><button className="btn">Save settings</button></div>
        </form>
      </section>

      <PublicLink id={id} revision={survey.updatedAt} />
      <section className="card" aria-labelledby="sharing-title">
        <div className="card-head">
          <div>
            <h2 id="sharing-title">Shared report link</h2>
            <p className="card-sub">Create a read-only link to the results. Free-text answers are left out of shared reports, This is different from the self-service response link above.</p>
          </div>
        </div>
        <div className="form-stack">
          <div className="form-row">
            <button type="button" className="btn btn-outline btn-sm" onClick={run('sharelink')}>{survey.shareToken ? 'Remove report link' : 'Create report link'}</button>
          </div>
          {survey.shareToken && <p className="copy-box"><a href={`/report/${survey.shareToken}`}>{location.origin}/report/{survey.shareToken}</a></p>}
        </div>
      </section>
    </div>
  </div>;
}
