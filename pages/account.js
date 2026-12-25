import { useState } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import { api } from '../lib/api';

const COPY = {
  invite: { eyebrow: 'Account setup', title: 'Set your password', label: 'Create a password', submit: 'Set password' },
  reset: { eyebrow: 'New password', title: 'Choose a new password', label: 'New password', submit: 'Save password' },
  verify: { eyebrow: 'Verify email', title: 'Verify your email', label: 'Password you registered with', submit: 'Verify email' },
  forgot: { eyebrow: 'Account help', title: 'Reset your password', label: 'Email', submit: 'Email me a reset link' }
};

export default function Account() {
  const { query: { verify, reset, invite }, isReady } = useRouter();
  const [message, setMessage] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  if (!isReady) return <div className="page-loading"><p role="status">Loading…</p></div>;
  const mode = invite ? 'invite' : reset ? 'reset' : verify ? 'verify' : 'forgot';
  const copy = COPY[mode];
  const submit = async e => {
    e.preventDefault(); setError(''); setBusy(true);
    const f = new FormData(e.target), password = f.get('password');
    try {
      const d = mode === 'invite' ? await api('activate', { token: invite, password })
        : mode === 'verify' ? await api('verify', { token: verify, password })
        : mode === 'reset' ? await api('reset', { token: reset, password })
        : await api('forgot', { email: f.get('email') });
      setMessage(d.message);
    } catch (x) { setError(x.message); }
    setBusy(false);
  };
  return <div className="auth-shell">
    <Link className="back-link" href="/">← Back to sign in</Link>
    <div className="auth-card">
      <p className="eyebrow">{copy.eyebrow}</p>
      <h1 className="auth-title">{copy.title}</h1>
      {mode === 'invite' && <p className="card-sub mt-sm">Your administrator created this account for you. Choose a password of at least 8 characters to sign in.</p>}
      {message ? <div className="stack-tight mt-sm">
        <p role="status" className="card-sub">{message}</p>
        {mode !== 'forgot' && <div><Link className="btn btn-outline btn-sm" href="/#signin">Go to sign in</Link></div>}
      </div> : <form onSubmit={submit} className="auth-form mt-sm">
        {mode !== 'forgot'
          ? <label className="field"><span className="field-label">{copy.label}</span><input name="password" type="password" minLength="8" required autoComplete={mode === 'verify' ? 'current-password' : 'new-password'} /></label>
          : <label className="field"><span className="field-label">Email</span><input name="email" type="email" required autoComplete="email" /></label>}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn btn-block" disabled={busy}>{busy ? 'Working…' : copy.submit}</button>
      </form>}
    </div>
  </div>;
}
