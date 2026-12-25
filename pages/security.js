import { useState } from 'react';
import QRCode from 'qrcode';
import { api } from '../lib/api';

export default function Security() {
  const [setup, setSetup] = useState(null), [message, setMessage] = useState('');
  const run = fn => async e => { e.preventDefault(); try { await fn(e); } catch (x) { setMessage(x.message); } };
  return <>
    <h1>Security and API</h1><p role="status">{message}</p>
    <button onClick={run(async () => { const d = await api('mfa/setup', {}); setSetup({ ...d, qr: await QRCode.toDataURL(d.url) }); })}>Set up two-step verification</button>
    {setup && <p><img src={setup.qr} alt="Authenticator QR code" /><br />Key: {setup.secret}</p>}
    <form onSubmit={run(async e => setMessage((await api('mfa/confirm', { code: new FormData(e.target).get('code') })).message))}>
      <label>Authenticator code (turns it on, or off if already on)<input name="code" inputMode="numeric" required /></label><button>Confirm code</button>
    </form>
    <p><a href="/api/oauth/microsoft?link=1">Connect Microsoft account</a></p>
    <button onClick={run(async () => setMessage('Copy your key now, it is shown once: ' + (await api('apikey', {})).key))}>Create new API key</button>
    <h2>Delete account</h2>
    <p>This permanently deletes your surveys and their responses.</p>
    <form onSubmit={run(async e => { await api('me', { email: new FormData(e.target).get('email') }, 'DELETE'); location.assign('/'); })}>
      <label>Type your email to confirm<input name="email" type="email" required /></label><button>Delete my account</button>
    </form>
  </>;
}
