import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { api } from '../lib/api';

export default function Billing() {
  const { query: { reference }, isReady } = useRouter();
  const [plan, setPlan] = useState(null), [message, setMessage] = useState('');
  useEffect(() => {
    if (!isReady) return;
    const confirm = reference ? api('confirm', { reference }).then(d => setMessage(d.message)).catch(e => setMessage(e.message)) : Promise.resolve();
    confirm.then(() => api('plan')).then(setPlan).catch(e => setMessage(e.message));
  }, [isReady, reference]);
  return <>
    <h1>Your plan</h1>
    <p role="status">{message}</p>
    {plan && <>
      <p>{plan.pro ? `Pro until ${new Date(plan.until).toLocaleDateString()}` : 'Free: 3 surveys, 100 responses each'}</p>
      <button onClick={() => api('upgrade', {}).then(d => location.assign(d.url)).catch(e => setMessage(e.message))}>Buy 30 days of Pro</button>
      <ul>{plan.payments.map(p => <li key={p._id}>{new Date(p.createdAt).toLocaleDateString()}: ₦{(p.amount / 100).toLocaleString()} ({p.reference})</li>)}</ul>
    </>}
  </>;
}
