import '../styles/app.css';
import '../styles/lagos.css';
import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { Poppins } from 'next/font/google';
import Sync from '../components/Sync';
import SiteHeader from '../components/SiteHeader';
import SiteFooter from '../components/SiteFooter';

const sans = Poppins({ subsets: ['latin'], weight: ['400', '500', '600', '700'], variable: '--font-sans', display: 'swap' });
const serif = Poppins({ subsets: ['latin'], weight: ['500', '600', '700'], variable: '--font-serif', display: 'swap' });

export default function App({ Component, pageProps, signedIn }) {
  const { pathname } = useRouter();
  // The server only sees the cookie on a full page load, so confirm the session in the browser too.
  const [initial] = useState(signedIn);
  const [me, setMe] = useState();
  const publicCanvas=pathname.startsWith('/p/')||pathname==='/collect';
  useEffect(() => {
    if(publicCanvas)return;
    api('me').then(setMe).catch(e => { if (e.status === 401) setMe(null); });
  }, [pathname,publicCanvas]);
  const loggedIn = me === undefined ? initial : Boolean(me);
  // Survey links open as a full-screen respondent experience without site chrome.
  const canvas = pathname.startsWith('/s/') || publicCanvas;
  return (
    <div className={`${sans.variable} ${serif.variable} app-root`}>
      <Head>
        <title>FieldSense — Field interviews, reported to clients</title>
        <meta name="description" content="FieldSense runs field research end to end: admins design surveys, field agents conduct interviews, and corporate clients sign in to view and export reports conducted on their behalf." />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="theme-color" content="#092f25" />
      </Head>
      {!publicCanvas&&<SiteHeader signedIn={loggedIn} me={me} />}
      <main className={canvas ? 'app-main is-canvas' : 'app-main'}>
        <Component {...pageProps} signedIn={loggedIn} />
      </main>
      {!publicCanvas&&<Sync me={me} />}
      {!canvas && <SiteFooter signedIn={loggedIn} />}
    </div>
  );
}

App.getInitialProps = async ({ ctx }) => {
  const cookie = ctx.req?.headers?.cookie || '';
  return { signedIn: /(?:^|;\s*)token=/.test(cookie) };
};
