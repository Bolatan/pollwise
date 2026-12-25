import Link from 'next/link';
import Brand from './Brand';

export default function SiteFooter({ signedIn }) {
  return <footer className="site-footer">
    <div className="site-footer-inner">
      <div className="footer-brand">
        <Brand />
        <p className="footer-tagline">Field interviews, run end to end. Admins design each study, field agents conduct the interviews, and corporate clients read the results.</p>
      </div>
      <div className="footer-cols">
        <div className="footer-col">
          <h4>Platform</h4>
          <Link href="/">Overview</Link>
          <Link href="/#how">How a study runs</Link>
          {!signedIn && <Link href="/#signin">Sign in</Link>}
        </div>
        <div className="footer-col">
          <h4>Account</h4>
          <Link href="/account">Reset password</Link>
          <Link href="/security">Account security</Link>
        </div>
      </div>
    </div>
    <div className="footer-bottom">
      <p>© {new Date().getFullYear()} FieldPulse · Accounts are provisioned by platform admins</p>
      <p>Powered by <a href="https://opensourcenet.com.ng" target="_blank" rel="noopener noreferrer">techtrends</a></p>
    </div>
  </footer>;
}
