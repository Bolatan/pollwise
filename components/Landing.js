import Link from 'next/link';
import { IconChat, IconBranch, IconChart, IconCheck } from './Icons';

const ROLES = [
  { icon: <IconChat />, title: 'Admins design the study', body: 'Platform admins build surveys with ten answer types, skip logic, response limits and closing dates — then assign each study to the corporate client it is conducted for.' },
  { icon: <IconBranch />, title: 'Field agents conduct interviews', body: 'Field agents sign in to an interview queue, open a study on any device, and record each respondent’s answers one question at a time.' },
  { icon: <IconChart />, title: 'Clients read the results', body: 'Corporate clients sign in to a read-only portal for the surveys conducted on their behalf, with live charts, filters and CSV, Excel or PDF exports.' }
];

const RULES = [
  { name: 'Access', title: 'No public sign-up', body: 'Every account is created by a platform admin and given one role: admin, field agent or corporate client.' },
  { name: 'Interviews', title: 'The field team only', body: 'Only field agents and admins can open a survey and record a response. Client accounts can never submit or edit an interview.' },
  { name: 'Reports', title: 'Scoped to each client', body: 'A corporate client only sees the studies conducted on their behalf — never another client’s surveys or data.' }
];

const ACCESS = [
  'Corporate clients: live reports for the studies run on your behalf',
  'Field agents: your queue of open interviews',
  'Admins: studies, accounts and every client report'
];

export default function Landing({ onSubmit, error, notice, signedIn }) {
  return <>
    <div className="announce">
      <p>Field agents conduct every interview. Corporate clients sign in to read the results. {signedIn ? <Link href="/">Go to your workspace</Link> : <a href="#signin">Sign in</a>}</p>
    </div>

    <section className="hero">
      <div className="hero-inner">
        <p className="eyebrow">Field research, run end to end</p>
        <h1>Interviews in the field.<br />Answers on your desk.</h1>
        <p className="hero-sub">Admins design the study, field agents conduct the interviews on any device, and corporate clients sign in to view and export the reports conducted on their behalf.</p>
        <div className="hero-actions">
          {signedIn ? <Link className="btn btn-light" href="/">Go to your workspace</Link> : <a className="btn btn-light" href="#signin">Sign in to your workspace</a>}
          <a className="btn btn-outline-light" href="#how">How a study runs</a>
        </div>
      </div>
      <div className="hero-stage" aria-hidden="true">
        <div className="hero-card">
          <div className="hero-card-top">
            <span className="hero-progress"><i /></span>
            <span className="hero-progress-label">Interview in progress</span>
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

    <section className="features" id="how" aria-labelledby="how-title">
      <h2 id="how-title" className="sr-only">How a study runs</h2>
      <div className="features-grid">
        {ROLES.map(r => <article className="feature" key={r.title}>
          <span className="feature-icon">{r.icon}</span>
          <h3>{r.title}</h3>
          <p>{r.body}</p>
        </article>)}
      </div>
    </section>

    <section className="pricing" aria-labelledby="rules-title">
      <div className="pricing-inner">
        <p className="eyebrow">Built around roles</p>
        <h2 id="rules-title" className="section-title">Who can do what</h2>
        <div className="pricing-grid pricing-grid-3">
          {RULES.map(r => <article className="plan" key={r.title}>
            <h3>{r.name}</h3>
            <p className="plan-heading">{r.title}</p>
            <p className="plan-note">{r.body}</p>
          </article>)}
        </div>
      </div>
    </section>

    {!signedIn && <section className="signin-section" id="signin">
      <div className="signin-grid">
        <div className="signin-copy">
          <p className="eyebrow">Sign in</p>
          <h2 className="section-title">Welcome back.</h2>
          <p className="lead">Use the account your platform admin set up for you. There is no public sign-up: every account is created and given a role by the platform admin.</p>
          <ul className="checklist">
            {ACCESS.map(item => <li key={item}><span className="check-icon"><IconCheck /></span>{item}</li>)}
          </ul>
        </div>
        <div className="auth-card">
          <h3>Sign in to FieldPulse</h3>
          <p className="card-sub">Enter your work email and password. First time here? Open the setup link in your invitation email.</p>
          <form onSubmit={onSubmit} className="auth-form">
            <label className="field">
              <span className="field-label">Email or username</span>
              <input name="email" type="text" required autoComplete="username" />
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
            <div className="auth-buttons auth-buttons-single">
              <button className="btn">Sign in</button>
            </div>
          </form>
          {notice && <p role="status" className="notice">{notice}</p>}
          <div className="auth-links"><Link href="/account">Forgot password or first-time setup?</Link></div>
        </div>
      </div>
    </section>}
  </>;
}
