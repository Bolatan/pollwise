import { clearDrafts } from '../lib/drafts';
import Link from 'next/link';
import { useRouter } from 'next/router';
import Brand from './Brand';
import { IconUser, IconSignOut } from './Icons';
import { api } from '../lib/api';

export default function SiteHeader({ signedIn, me }) {
  const who = me ? `Account: ${me.name || me.email}` : 'Account';
  const { pathname, query } = useRouter();
  const interviewing = pathname === '/s/[id]' && !query.results;
  // don't let a stray tap on the header throw away an interview in progress
  const guard = e => {
    if (interviewing && e.target.closest('a, button') && !confirm('Leave this interview? Unsaved answers will be lost.')) { e.preventDefault(); e.stopPropagation(); }
  };
  const signOut = async () => {
    try { await api('logout', {}); clearDrafts(); location.assign('/'); } catch { alert('Could not sign out. Please try again.'); }
  };
  return <header className="site-header" onClickCapture={guard}>
    <div className="site-header-inner">
      <div className="header-left">
        <Brand />
        <nav className="header-nav" aria-label="Primary">
          <Link href="/" className="header-link">Home</Link>
          {signedIn && me?.role!=='client' && <Link href="/research" className="header-link">Research</Link>}
          {signedIn && <Link href="/welcome" className="header-link">Landing page</Link>}
        </nav>
      </div>
      <div className="header-actions">
        {signedIn ? (
          <>
            <Link href="/profile" className="header-icon" aria-label={who} title={who}><IconUser /></Link>
            <button type="button" className="header-icon" aria-label="Sign out" title="Sign out" onClick={signOut}><IconSignOut /></button>
          </>
        ) : (
          <Link href="/#signin" className="btn btn-light btn-sm">Sign in</Link>
        )}
      </div>
    </div>
  </header>;
}
