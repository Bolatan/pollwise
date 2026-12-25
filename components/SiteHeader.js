import Link from 'next/link';
import Brand from './Brand';

const LINKS = [
  { href: '/', label: 'Surveys' },
  { href: '/billing', label: 'Plan & billing' },
  { href: '/security', label: 'Security & API' }
];

export default function SiteHeader({ signedIn }) {
  return <header className="site-header">
    <div className="site-header-inner">
      <div className="header-left">
        <Brand />
        <nav className="header-nav" aria-label="Primary">
          {LINKS.map(l => <Link key={l.href} href={l.href} className="header-link">{l.label}</Link>)}
        </nav>
      </div>
      <div className="header-actions">
        {signedIn ? (
          <Link href="/#builder" className="btn btn-light btn-sm">New survey</Link>
        ) : (
          <>
            <Link href="/#signin" className="header-link">Log in</Link>
            <Link href="/#signin" className="btn btn-light btn-sm">Sign up</Link>
          </>
        )}
      </div>
    </div>
  </header>;
}
