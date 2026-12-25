import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import Results from '../../components/Results';
import { api } from '../../lib/api';

export default function Report() {
  const { query: { token } } = useRouter();
  const [data, setData] = useState(null), [error, setError] = useState('');
  useEffect(() => { if (token) api('view/' + token).then(setData).catch(e => setError(e.message)); }, [token]);
  return data ? <><h1>{data.survey.title}</h1><Results {...data} /></> : <p>{error || 'Loading…'}</p>;
}
