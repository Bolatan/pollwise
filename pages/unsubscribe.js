import { useState } from 'react';
import { useRouter } from 'next/router';
import { api } from '../lib/api';
export default function Unsubscribe() {
  const { query: { t } } = useRouter();
  const [message, setMessage] = useState('');
  return <><h1>Stop invitation emails</h1>{message ? <p>{message}</p>
    : <button disabled={!t} onClick={() => api('unsubscribe', { token: t }).then(d => setMessage(d.message)).catch(e => setMessage(e.message))}>Unsubscribe</button>}</>;
}
