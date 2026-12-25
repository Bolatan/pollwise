import '../styles/app.css';
import Head from 'next/head';
import Link from 'next/link';

export default function App({ Component, pageProps }) {
  return <>
    <Head>
      <title>Pollwise</title>
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,400..800&display=swap" />
    </Head>
    <header><Link href="/" className="logo"><span aria-hidden="true">✓</span> Pollwise</Link><p>Your people get something to say</p></header>
    <main><Component {...pageProps} /></main>
    <footer>Pollwise · Made in Nigeria</footer>
  </>;
}
