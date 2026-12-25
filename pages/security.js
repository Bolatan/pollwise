import { useEffect, useState } from 'react';
import Link from 'next/link';
import QRCode from 'qrcode';
import { api } from '../lib/api';

export default function Security() {
  const [setup, setSetup] = useState(null), [message, setMessage] = useState(''), [me, setMe] = useState(null);
  const run = fn => async e => { e?.preventDefault(); try { await fn(e); } catch (x) { setMessage(x.message); } };
  useEffect(() => { api('me').then(setMe).catch(() => {}); }, []);
  const staff = Boolean(me) && (me.isSuperAdmin || me.role === 'admin');
  return <div className="page page-narrow">
    <Link className="back-link" href="/">← Back to workspace</Link>
    <header className="page-head">
      <div>
        <p className="eyebrow">Account</p>
        <h1>Security</h1>
        <p className="lead">Protect your account with two-step verification{staff ? ' and generate keys for the API' : ''}.</p>
      </div>
    </header>
    {message && <p role="status" className="notice">{message}</p>}
    <div className="stack mt-md">
      <section className="card" aria-labelledby="mfa-title">
        <div className="card-head">
          <div>
            <h2 id="mfa-title">Two-step verification</h2>
            <p className="card-sub">Use an authenticator app to add a code at sign-in.</p>
          </div>
          <button type="button" className="btn btn-sm" onClick={run(async () => { const d = await api('mfa/setup', {}); setSetup({ ...d, qr: await QRCode.toDataURL(d.url) }); })}>Set up two-step verification</button>
        </div>
        {setup && <div className="qr-box"><img src={setup.qr} alt="Authenticator QR code" /><span>Key: <code>{setup.secret}</code></span></div>}
        <form onSubmit={run(async e => setMessage((await api('mfa/confirm', { code: new FormData(e.target).get('code') })).message))} className="form-stack mt-sm">
          <label className="field">
            <span className="field-label">Authenticator code</span>
            <span className="field-hint">Turns it on, or off if it is already on.</span>
            <input name="code" inputMode="numeric" required autoComplete="one-time-code" />
          </label>
          <div className="form-row"><button className="btn btn-outline">Confirm code</button></div>
        </form>
      </section>

      <section className="card" aria-labelledby="connect-title">
        <div className="card-head">
          <div>
            <h2 id="connect-title">Connected accounts</h2>
            <p className="card-sub">Link a Microsoft account so you can sign in with it.</p>
          </div>
          <a className="btn btn-outline btn-sm" href="/api/oauth/microsoft?link=1">Connect Microsoft account</a>
        </div>
      </section>

      {staff && <section className="card" aria-labelledby="keys-title">
        <div className="card-head">
          <div>
            <h2 id="keys-title">API keys</h2>
            <p className="card-sub">Keys are shown once when you create them, so copy it right away.</p>
          </div>
          <button type="button" className="btn btn-sm" onClick={run(async () => setMessage('Copy your key now, it is shown once: ' + (await api('apikey', {})).key))}>Create new API key</button>
        </div>
      </section>}

      {me?.role === 'client' ? <section className="card card-danger" aria-labelledby="delete-title">
        <div className="card-head">
          <div>
            <h2 id="delete-title">Delete account</h2>
            <p className="card-sub">This removes your sign-in and ends access to your reports portal.</p>
          </div>
        </div>
        <form onSubmit={run(async e => { await api('me', { email: new FormData(e.target).get('email') }, 'DELETE'); location.assign('/'); })} className="form-stack">
          <label className="field"><span className="field-label">Type your email to confirm</span><input name="email" type="email" required autoComplete="email" /></label>
          <div className="form-row"><button className="btn btn-danger">Delete my account</button></div>
        </form>
      </section> : me && <section className="card" aria-labelledby="removal-title">
        <div className="card-head">
          <div>
            <h2 id="removal-title">Account removal</h2>
            <p className="card-sub">Staff and field accounts are removed by the super admin from the accounts console. Contact your administrator if you need to leave the platform.</p>
          </div>
        </div>
      </section>}
    </div>
  </div>;
}
