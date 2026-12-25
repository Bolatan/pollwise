import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import { api } from '../lib/api';

export default function Billing() {
  const { query: { reference }, isReady } = useRouter();
  const [plan, setPlan] = useState(null), [message, setMessage] = useState('');
  useEffect(() => {
    if (!isReady) return;
    const confirm = reference ? api('confirm', { reference }).then(d => setMessage(d.message)).catch(e => setMessage(e.message)) : Promise.resolve();
    confirm.then(() => api('plan')).then(setPlan).catch(e => setMessage(e.message));
  }, [isReady, reference]);
  return <div className="page page-narrow">
    <Link className="back-link" href="/">← All surveys</Link>
    <header className="page-head">
      <div>
        <p className="eyebrow">Billing</p>
        <h1>Your plan</h1>
        <p className="lead">Free includes 3 surveys with 100 responses each. Pro lifts both limits for 30 days.</p>
      </div>
    </header>
    {message && <p role="status" className="notice">{message}</p>}
    {plan && <div className="stack mt-md">
      <section className="card" aria-labelledby="plan-title">
        <p className="eyebrow">{plan.pro ? 'Current plan' : 'Free plan'}</p>
        <div className="tf-price">
          <strong id="plan-title">{plan.pro ? 'Pro' : 'Free'}</strong>
          <span>{plan.pro ? `until ${new Date(plan.until).toLocaleDateString()}` : '3 surveys · 100 responses each'}</span>
        </div>
        <p className="card-sub">Buy 30 days of Pro to publish more surveys and collect more responses.</p>
        <button type="button" className="btn" onClick={() => api('upgrade', {}).then(d => location.assign(d.url)).catch(e => setMessage(e.message))}>Buy 30 days of Pro</button>
      </section>
      <section className="card" aria-labelledby="payments-title">
        <div className="card-head">
          <div>
            <h2 id="payments-title">Payment history</h2>
            <p className="card-sub">Receipts for Pro purchases on this account.</p>
          </div>
        </div>
        {plan.payments.length ? <ul className="list-plain">{plan.payments.map(p => <li key={p._id}>
          <span>{new Date(p.createdAt).toLocaleDateString()}</span>
          <span className="meta">₦{(p.amount / 100).toLocaleString()} · {p.reference}</span>
        </li>)}</ul> : <p className="result-empty">No payments yet.</p>}
      </section>
    </div>}
  </div>;
}
