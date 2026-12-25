import '../styles/app.css';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { Inter, Instrument_Serif } from 'next/font/google';
import SiteHeader from '../components/SiteHeader';
import SiteFooter from '../components/SiteFooter';

const sans = Inter({ subsets: ['latin'], variable: '--font-sans', display: 'swap' });
const serif = Instrument_Serif({ subsets: ['latin'], weight: '400', variable: '--font-serif', display: 'swap' });

export default function App({ Component, pageProps, signedIn }) {
  const { pathname } = useRouter();
  // Survey links open as a full-screen respondent experience without site chrome.
  const canvas = pathname.startsWith('/s/');
  return (
    <div className={`${sans.variable} ${serif.variable} app-root`}>
      <Head>
        <title>Pollwise — Ask people. See what they say.</title>
        <meta name="description" content="Build conversational surveys, share a link or QR code, and watch results come in live — with skip logic, ten answer types, exports and shareable reports." />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="theme-color" content="#2a222b" />
      </Head>
      {!canvas && <SiteHeader signedIn={signedIn} />}
      <main className={canvas ? 'app-main is-canvas' : 'app-main'}>
        <Component {...pageProps} signedIn={signedIn} />
      </main>
      {!canvas && <SiteFooter />}
    </div>
  );
}

App.getInitialProps = async ({ ctx }) => {
  const cookie = ctx.req?.headers?.cookie || '';
  return { signedIn: /(?:^|;\s*)token=/.test(cookie) };
};
