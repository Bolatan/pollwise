import { useState } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import { api } from '../lib/api';

export default function Account() {
  const { query: { verify, reset }, isReady } = useRouter();
  const [message, setMessage] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  if (!isReady) return <p>Loading…</p>;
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
  return <>
    <h1>{verify ? 'Verify your email' : reset ? 'Choose a new password' : 'Reset your password'}</h1>
    {message ? <p>{message}</p> : <form onSubmit={submit}>
      {verify || reset
        ? <label>{verify ? 'Password you registered with' : 'New password'}<input name="password" type="password" minLength="8" required /></label>
        : <label>Email<input name="email" type="email" required /></label>}
      <p className="error" role="alert">{error}</p>
      <button disabled={busy}>{verify ? 'Verify email' : reset ? 'Save password' : 'Email me a reset link'}</button>
    </form>}
    <p><Link href="/">Go to sign in</Link></p>
  </>;
}
