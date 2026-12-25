import { useState } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import { api } from '../lib/api';

export default function Account() {
  const { query: { verify, reset }, isReady } = useRouter();
  const [message, setMessage] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  if (!isReady) return <div className="page-loading"><p role="status">Loading…</p></div>;
  const submit = async e => {
    e.preventDefault(); setError(''); setBusy(true);
    const f = new FormData(e.target), email = f.get('email'), password = f.get('password');
    try {
      const d = verify ? await api('verify', { token: verify, password })
        : reset ? await api('reset', { token: reset, password })
        : await api('forgot', { email });
      setMessage(d.message);
    } catch (x) { setError(x.message); }
    setBusy(false);
  };
  return <div className="auth-shell">
    <Link className="back-link" href="/">← Back to sign in</Link>
    <div className="auth-card">
      <p className="eyebrow">{verify ? 'Verify email' : reset ? 'New password' : 'Account help'}</p>
      <h1 className="auth-title">{verify ? 'Verify your email' : reset ? 'Choose a new password' : 'Reset your password'}</h1>
      {message ? <p role="status" className="card-sub">{message}</p> : <form onSubmit={submit} className="auth-form mt-sm">
        {verify || reset
          ? <label className="field"><span className="field-label">{verify ? 'Password you registered with' : 'New password'}</span><input name="password" type="password" minLength="8" required autoComplete={reset ? 'new-password' : 'current-password'} /></label>
          : <label className="field"><span className="field-label">Email</span><input name="email" type="email" required autoComplete="email" /></label>}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn btn-block" disabled={busy}>{verify ? 'Verify email' : reset ? 'Save password' : 'Email me a reset link'}</button>
      </form>}
    </div>
  </div>;
}
