import Link from 'next/link';
import Brand from './Brand';

export default function SiteFooter() {
  return <footer className="site-footer">
    <div className="site-footer-inner">
      <div className="footer-brand">
        <Brand />
        <p className="footer-tagline">Ask people. See what they say. Conversational surveys from Lagos to Kano, and everywhere in between.</p>
      </div>
      <div className="footer-cols">
        <div className="footer-col">
          <h4>Product</h4>
          <Link href="/">Surveys</Link>
          <Link href="/billing">Plan &amp; billing</Link>
          <Link href="/security">Security &amp; API</Link>
        </div>
        <div className="footer-col">
          <h4>Account</h4>
          <Link href="/">Sign in</Link>
          <Link href="/account">Reset password</Link>
        </div>
      </div>
    </div>
    <p className="footer-bottom">© {new Date().getFullYear()} Pollwise. All rights reserved.</p>
  </footer>;
}
