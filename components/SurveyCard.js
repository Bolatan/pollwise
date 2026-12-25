import Link from 'next/link';
import { IconPoll } from './Icons';

const TONES = ['tone-lilac', 'tone-peach', 'tone-butter', 'tone-mint', 'tone-sky'];

export default function SurveyCard({ survey: s, qr, index, actions }) {
  const client = (s.companies || []).join(', ');
  return <article className="survey-card">
    <div className="survey-card-top">
      <span className={`survey-badge ${TONES[index % TONES.length]}`} aria-hidden="true"><IconPoll /></span>
      <div className="survey-card-status">
        {s.archived ? <span className="pill">Archived</span> : s.closed && <span className="pill">Closed</span>}
        {client && <span className="pill pill-accent">For {client}</span>}
      </div>
    </div>
    <h3 className="survey-title">{s.title}</h3>
    <p className="survey-meta">
      {s.count || 0} {s.count === 1 ? 'response' : 'responses'} · {s.questions} {s.questions === 1 ? 'question' : 'questions'}
      {!client && ' · Internal study'}
    </p>
    <div className="survey-links">
      <Link href={`/s/${s._id}`} className="btn btn-sm">Start interview</Link>
      <Link href={`/s/${s._id}?results=1`} className="btn btn-outline btn-sm">Results</Link>
      <Link href={`/manage/${s._id}`} className="btn btn-outline btn-sm">Manage</Link>
    </div>
    <div className="survey-tools">
      <button type="button" className="btn btn-ghost btn-xs" onClick={() => actions.copy(s)}>Copy interview link</button>
      <button type="button" className="btn btn-ghost btn-xs" onClick={() => actions.showQr(s)}>{qr[s._id] ? 'Hide QR code' : 'Show QR code'}</button>
      <button type="button" className="btn btn-ghost btn-xs" onClick={() => actions.duplicate(s)}>Duplicate</button>
      <button type="button" className="btn btn-ghost btn-xs" onClick={() => actions.edit(s)}>Edit questions</button>
      <button type="button" className="btn btn-ghost btn-xs" onClick={() => actions.archive(s)}>{s.archived ? 'Unarchive' : 'Archive'}</button>
      <button type="button" className="btn btn-ghost btn-xs btn-danger-text" onClick={() => actions.remove(s)}>Delete</button>
    </div>
    {qr[s._id] && <img className="survey-qr" src={qr[s._id]} alt={`QR code for ${s.title}`} />}
  </article>;
}
