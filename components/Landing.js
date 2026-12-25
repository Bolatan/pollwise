import Link from 'next/link';
import { IconChat, IconBranch, IconChart, IconCheck } from './Icons';

const FEATURES = [
  { icon: <IconChat />, title: 'Conversational by design', body: 'One question at a time, with a progress bar and keyboard-friendly controls, so more people finish your survey.' },
  { icon: <IconBranch />, title: 'Logic that adapts', body: 'Skip questions based on earlier answers, and ask for a name or email only when you actually need it.' },
  { icon: <IconChart />, title: 'Answers you can use', body: 'Live results, cross-tabs, CSV and Excel exports, and a shareable report link for the people who need to know.' }
];

const INCLUDED = [
  'Free plan: 3 surveys with 100 responses each',
  'Ten answer types, from ratings to ranking',
  'Skip logic, QR codes and shareable results'
];

const PLANS = [
  { name: 'Free', price: '₦0', note: '3 surveys, 100 responses each.' },
  { name: 'Pro', price: '₦5,000', period: '30 days', note: 'Unlimited surveys and responses.', featured: true }
];

export default function Landing({ onSubmit, error, notice }) {
  return <>
    <div className="announce">
      <p>Skip logic, ten answer types and live results are all included — <a href="#signin">create an account</a></p>
    </div>

    <section className="hero">
      <div className="hero-inner">
        <p className="eyebrow">Surveys &amp; polls</p>
        <h1>Ask people.<br />See what they say.</h1>
        <p className="hero-sub">From Lagos to Kano, hear what people think. Build a conversational survey in minutes, share a link or QR code, and watch the answers come in.</p>
        <div className="hero-actions">
          <a className="btn btn-light" href="#signin">Create free account</a>
          <a className="btn btn-outline-light" href="#signin">Sign in</a>
        </div>
      </div>
      <div className="hero-stage" aria-hidden="true">
        <div className="hero-card">
          <div className="hero-card-top">
            <span className="hero-progress"><i /></span>
            <span className="hero-progress-label">Question 3 of 5</span>
          </div>
          <p className="hero-question">How likely are you to recommend us to a friend?</p>
          <div className="hero-scale">
            {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => <span key={n} className={n === 9 ? 'is-picked' : ''}>{n}</span>)}
          </div>
          <div className="hero-card-foot">
            <span className="tf-kbd">press Enter ↵</span>
            <span className="hero-ok">OK</span>
          </div>
        </div>
      </div>
    </section>

    <section className="features" aria-label="What you can do with Pollwise">
      <div className="features-grid">
        {FEATURES.map(f => <article className="feature" key={f.title}>
          <span className="feature-icon">{f.icon}</span>
          <h2>{f.title}</h2>
          <p>{f.body}</p>
        </article>)}
      </div>
    </section>

    <section className="pricing" aria-labelledby="pricing-title">
      <div className="pricing-inner">
        <p className="eyebrow">Plans</p>
        <h2 id="pricing-title" className="section-title">Simple pricing</h2>
        <div className="pricing-grid">
          {PLANS.map(p => <article className={'plan' + (p.featured ? ' is-featured' : '')} key={p.name}>
            <h3>{p.name}</h3>
            <p className="plan-price">{p.price}{p.period && <span> / {p.period}</span>}</p>
            <p className="plan-note">{p.note}</p>
          </article>)}
        </div>
      </div>
    </section>

    <section className="signin-section" id="signin">
      <div className="signin-grid">
        <div className="signin-copy">
          <p className="eyebrow">Get started</p>
          <h2 className="section-title">Start asking.<br />Start hearing.</h2>
          <p className="lead">Sign in to pick up where you left off, or create an account and publish your first survey in a couple of minutes.</p>
          <ul className="checklist">
            {INCLUDED.map(item => <li key={item}><span className="check-icon"><IconCheck /></span>{item}</li>)}
          </ul>
        </div>
        <div className="auth-card">
          <h3>Sign in to Pollwise</h3>
          <p className="card-sub">Use your email and password, or create a new account below.</p>
          <form onSubmit={onSubmit} className="auth-form">
            <label className="field">
              <span className="field-label">Email</span>
              <input name="email" type="email" required autoComplete="email" />
            </label>
            <label className="field">
              <span className="field-label">Password</span>
              <input name="password" type="password" minLength="8" required autoComplete="current-password" />
            </label>
            <label className="field">
              <span className="field-label">Authenticator code <span className="field-hint">(only if you turned it on)</span></span>
              <input name="code" inputMode="numeric" autoComplete="one-time-code" />
            </label>
            {error && <p className="error" role="alert">{error}</p>}
            <div className="auth-buttons">
              <button value="login" className="btn">Sign in</button>
              <button value="register" className="btn btn-outline">Create account</button>
            </div>
          </form>
          {notice && <p role="status" className="notice">{notice}</p>}
          <div className="auth-links"><Link href="/account">Forgot password?</Link></div>
          <div className="divider"><span>or continue with</span></div>
          <div className="oauth-grid">
            <a className="btn btn-outline btn-block" href="/api/oauth/google">Continue with Google</a>
            <a className="btn btn-outline btn-block" href="/api/oauth/microsoft">Continue with Microsoft</a>
          </div>
        </div>
      </div>
    </section>
  </>;
}
