import Link from 'next/link';
import SurveyCard from './SurveyCard';
import SurveyBuilder from './SurveyBuilder';
import { IconPoll } from './Icons';

export default function Dashboard({ list, qr, notice, actions, builder }) {
  return <div className="page">
    <header className="page-head">
      <div>
        <p className="eyebrow">Workspace</p>
        <h1>Your surveys</h1>
        <p className="lead">Build, share and read results in one place.</p>
      </div>
      <div className="page-actions">
        <Link href="/billing" className="btn btn-outline btn-sm">Plan &amp; billing</Link>
        <Link href="/security" className="btn btn-outline btn-sm">Security &amp; API</Link>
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
        <p>Start with a template below or build one from scratch — it takes a couple of minutes.</p>
        <a className="btn btn-sm" href="#builder">Create your first survey</a>
      </div> : <div className="card-grid">
        {list.map((s, i) => <SurveyCard key={s._id} survey={s} qr={qr} index={i} actions={actions} />)}
      </div>}
    </section>
    <SurveyBuilder builder={builder} error={builder.error} previewQuestions={builder.previewQuestions} />
  </div>;
}
