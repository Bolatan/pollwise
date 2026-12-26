import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api } from '../lib/api';

export default function Brand({ href = '/' }) {
  const [name, setName] = useState('');
  useEffect(() => { api('brand').then(d => setName(d.name)).catch(() => {}); }, []);
  return <Link href={href} className="brand" aria-label={`${name || 'FieldPulse'} home`}>
    <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
    <span className="brand-word">{name || 'fieldpulse'}</span>
  </Link>;
}
