import Link from 'next/link';

export default function Brand({ href = '/' }) {
  return <Link href={href} className="brand" aria-label="Pollwise home">
    <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
    <span className="brand-word">pollwise</span>
  </Link>;
}
