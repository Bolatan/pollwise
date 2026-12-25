import { useState } from 'react';
import { useRouter } from 'next/router';
import { api } from '../lib/api';

export default function Unsubscribe() {
  const { query: { t } } = useRouter();
  const [message, setMessage] = useState('');
  return <div className="auth-shell">
    <div className="auth-card">
      <p className="eyebrow">Invitations</p>
      <h1 className="auth-title">Stop invitation emails</h1>
      <p className="card-sub">Opt out of survey invitations sent through FieldPulse.</p>
      {message ? <p role="status">{message}</p>
        : <button type="button" className="btn" disabled={!t} onClick={() => api('unsubscribe', { token: t }).then(d => setMessage(d.message)).catch(e => setMessage(e.message))}>Unsubscribe</button>}
    </div>
  </div>;
}
