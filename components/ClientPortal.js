import Link from 'next/link';
import { IconChart, IconArrowRight } from './Icons';
import { clientLabel } from '../lib/roles';

const TONES = ['tone-lilac', 'tone-peach', 'tone-butter', 'tone-mint', 'tone-sky'];

export default function ClientPortal({ me, surveys, actions, notice }) {
  return <div className="page">
    <header className="page-head">
      <div>
        <p className="eyebrow">Corporate client · {clientLabel(me)}</p>
        <h1>Your reports</h1>
        <p className="lead">Surveys conducted on your behalf by FieldPulse field agents. Open a report to explore the results, or export the data to your own tools.</p>
      </div>
      <div className="page-actions">
        <span className="pill pill-role">Corporate client</span>
        <Link href="/security" className="btn btn-outline btn-sm">Security</Link>
        <button type="button" className="btn btn-ghost btn-sm" onClick={actions.signOut}>Sign out</button>
      </div>
    </header>
    {notice && <p role="status" className="notice">{notice}</p>}
    <section aria-labelledby="reports-heading">
      <div className="section-head">
        <h2 id="reports-heading">Reports on your behalf</h2>
        <span className="count-pill">{surveys.length} {surveys.length === 1 ? 'report' : 'reports'}</span>
      </div>
      {surveys.length === 0 ? <div className="empty-state">
        <span className="survey-badge tone-lilac" aria-hidden="true"><IconChart /></span>
        <h3>No reports yet</h3>
        <p>Surveys conducted on your behalf will appear here as soon as the FieldPulse team assigns them to your organisation.</p>
      </div> : <div className="card-grid">
        {surveys.map((s, i) => {
          const status = s.archived ? 'Archived' : s.closed ? 'Closed' : 'Collecting';
          return <article className="survey-card" key={s._id}>
            <div className="survey-card-top">
              <span className={`survey-badge ${TONES[i % TONES.length]}`} aria-hidden="true"><IconChart /></span>
              <div className="survey-card-status">
                <span className={`pill ${status === 'Collecting' ? 'pill-live' : ''}`}>{status}</span>
              </div>
            </div>
            <h3 className="survey-title">{s.title}</h3>
            <p className="survey-meta">{s.count || 0} {s.count === 1 ? 'response' : 'responses'} · {s.questions} {s.questions === 1 ? 'question' : 'questions'}</p>
            <div className="survey-links">
              <Link href={`/s/${s._id}?results=1`} className="btn btn-sm">View report <IconArrowRight /></Link>
              <a className="btn btn-outline btn-sm" href={`/api/export/${s._id}`}>Export CSV</a>
              <a className="btn btn-outline btn-sm" href={`/api/export/${s._id}?format=xlsx`}>Export Excel</a>
            </div>
            <div className="survey-tools">
              <span className="survey-meta">PDF: open the report and choose Print or save as PDF.</span>
            </div>
          </article>;
        })}
      </div>}
    </section>
  </div>;
}
