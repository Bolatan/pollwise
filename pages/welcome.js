import { useState } from 'react';
import Landing from '../components/Landing';
import { api } from '../lib/api';

// the public landing page, open to everyone, signed in or not
export default function Welcome({ signedIn }) {
  const [error, setError] = useState('');
  const sign = async e => {
    e.preventDefault(); setError('');
    const f = new FormData(e.target);
    try { await api('login', { email: f.get('email'), password: f.get('password'), code: f.get('code') }); location.assign('/'); }
    catch (x) { setError(x.message); }
  };
  return <Landing onSubmit={sign} error={error} signedIn={signedIn} />;
}
