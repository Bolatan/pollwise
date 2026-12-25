import Link from 'next/link';
import { IconPoll, IconArrowRight } from './Icons';

const TONES = ['tone-lilac', 'tone-peach', 'tone-butter', 'tone-mint', 'tone-sky'];

export default function AgentPortal({ me, surveys, actions, notice }) {
  return <div className="page">
    <header className="page-head">
      <div>
        <p className="eyebrow">Field agent · {me.email}</p>
        <h1>Interview queue</h1>
        <p className="lead">Open a study to start an interview. Each response is recorded against your agent account as you go, and reports stay with admins and the client.</p>
      </div>
      <div className="page-actions">
        <span className="pill pill-role">Field agent</span>
        <Link href="/security" className="btn btn-outline btn-sm">Security</Link>
        <button type="button" className="btn btn-ghost btn-sm" onClick={actions.signOut}>Sign out</button>
      </div>
    </header>
    {notice && <p role="status" className="notice">{notice}</p>}
    <section aria-labelledby="queue-heading">
      <div className="section-head">
        <h2 id="queue-heading">Surveys open for interviews</h2>
        <span className="count-pill">{surveys.length} open</span>
      </div>
      {surveys.length === 0 ? <div className="empty-state">
        <span className="survey-badge tone-lilac" aria-hidden="true"><IconPoll /></span>
        <h3>No surveys open right now</h3>
        <p>When an admin publishes a study for field interviews, it will appear here.</p>
      </div> : <div className="card-grid">
        {surveys.map((s, i) => <article className="survey-card" key={s._id}>
          <div className="survey-card-top">
            <span className={`survey-badge ${TONES[i % TONES.length]}`} aria-hidden="true"><IconPoll /></span>
            <div className="survey-card-status">
              <span className="pill">{s.questions} {s.questions === 1 ? 'question' : 'questions'}</span>
            </div>
          </div>
          <h3 className="survey-title">{s.title}</h3>
          <p className="survey-meta">{s.count || 0} {s.count === 1 ? 'interview' : 'interviews'} recorded so far</p>
          <div className="survey-links">
            <Link href={`/s/${s._id}`} className="btn btn-sm">Start interview <IconArrowRight /></Link>
          </div>
        </article>)}
      </div>}
    </section>
  </div>;
}
