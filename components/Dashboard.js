import Link from 'next/link';
import SurveyCard from './SurveyCard';
import SurveyBuilder from './SurveyBuilder';
import { IconPoll } from './Icons';
import { ROLE_LABELS } from '../lib/roles';

export default function Dashboard({ me, list, clients, qr, notice, actions, builder }) {
  return <div className="page">
    <header className="page-head">
      <div>
        <p className="eyebrow">{me.isSuperAdmin ? 'Super admin' : 'Admin'} · {me.email}</p>
        <h1>Survey workspace</h1>
        <p className="lead">Design studies, assign each one to the corporate client it is conducted for, and read results as field interviews come in.</p>
      </div>
      <div className="page-actions">
        <span className="pill pill-role">{ROLE_LABELS[me.role] || 'Admin'}</span>
        <Link href="/admin" className="btn btn-sm">Accounts &amp; moderation</Link>
        <Link href="/security" className="btn btn-outline btn-sm">Security</Link>
        <button type="button" className="btn btn-ghost btn-sm" onClick={actions.signOut}>Sign out</button>
      </div>
    </header>
    {notice && <p role="status" className="notice">{notice}</p>}
    <section aria-labelledby="surveys-heading">
      <div className="section-head">
        <h2 id="surveys-heading">All surveys</h2>
        <span className="count-pill">{list.length} {list.length === 1 ? 'survey' : 'surveys'}</span>
      </div>
      {list.length === 0 ? <div className="empty-state">
        <span className="survey-badge tone-lilac" aria-hidden="true"><IconPoll /></span>
        <h3>No surveys yet</h3>
        <p>Start from a template below or build a study from scratch, then assign it to the corporate client it is conducted for.</p>
        <a className="btn btn-sm" href="#builder">Create your first survey</a>
      </div> : <div className="card-grid">
        {list.map((s, i) => <SurveyCard key={s._id} survey={s} qr={qr} index={i} actions={actions} />)}
      </div>}
    </section>
    <SurveyBuilder builder={builder} clients={clients} error={builder.error} previewQuestions={builder.previewQuestions} />
  </div>;
}
