import Link from 'next/link';

export default function Brand({ href = '/' }) {
  return <Link href={href} className="brand" aria-label="FieldPulse home">
    <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
    <span className="brand-word">fieldpulse</span>
  </Link>;
}
