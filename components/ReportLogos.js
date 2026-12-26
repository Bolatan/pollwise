import { useEffect, useState } from 'react';
import { api } from '../lib/api';
export default function ReportLogos({ id }) {
  const [list, setList] = useState([]);
  useEffect(() => { api('report-logos/' + id).then(setList).catch(() => {}); }, [id]);
  return <div style={{ display: 'flex', justifyContent: 'space-between' }}>{list.map((src, i) => <img key={i} src={src} alt="Logo" style={{ maxHeight: 70, maxWidth: 180 }} />)}</div>;
}
