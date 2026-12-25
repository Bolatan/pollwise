import Link from 'next/link';
import Brand from './Brand';
import { IconUser, IconSignOut } from './Icons';
import { api } from '../lib/api';

export default function SiteHeader({ signedIn, me }) {
  const who = me ? `Account: ${me.name || me.email}` : 'Account';
  const signOut = async () => {
    try { await api('logout', {}); location.assign('/'); } catch { alert('Could not sign out. Please try again.'); }
  };
  return <header className="site-header">
    <div className="site-header-inner">
      <div className="header-left">
        <Brand />
        <nav className="header-nav" aria-label="Primary">
          <Link href="/" className="header-link">{signedIn ? 'Workspace' : 'Overview'}</Link>
        </nav>
      </div>
      <div className="header-actions">
        {signedIn ? (
          <>
            <Link href="/security" className="header-icon" aria-label={who} title={who}><IconUser /></Link>
            <button type="button" className="header-icon" aria-label="Sign out" title="Sign out" onClick={signOut}><IconSignOut /></button>
          </>
        ) : (
          <Link href="/#signin" className="btn btn-light btn-sm">Sign in</Link>
        )}
      </div>
    </div>
  </header>;
}
