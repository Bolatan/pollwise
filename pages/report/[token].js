import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import Results from '../../components/Results';
import { api } from '../../lib/api';

export default function Report() {
  const { query: { token } } = useRouter();
  const [data, setData] = useState(null), [error, setError] = useState('');
  useEffect(() => { if (token) api('view/' + token).then(setData).catch(e => setError(e.message)); }, [token]);
  if (!data) return <div className="page-loading"><p role="status">{error || 'Loading…'}</p></div>;
  return <div className="page">
    <header className="page-head result-page-head">
      <div>
        <p className="eyebrow">Shared report</p>
        <h1>{data.survey.title}</h1>
      </div>
    </header>
    <Results {...data} />
  </div>;
}
