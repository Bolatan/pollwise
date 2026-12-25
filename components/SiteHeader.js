import Link from 'next/link';
import Brand from './Brand';

export default function SiteHeader({ signedIn }) {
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
          <Link href="/security" className="header-link">Account security</Link>
        ) : (
          <Link href="/#signin" className="btn btn-light btn-sm">Sign in</Link>
        )}
      </div>
    </div>
  </header>;
}
