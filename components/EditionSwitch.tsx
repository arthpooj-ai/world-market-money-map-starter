'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export default function EditionSwitch() {
  const path = usePathname() || '/';
  const india = path.startsWith('/india');
  return (
    <div className="seg edition" role="tablist" aria-label="Dashboard edition">
      <Link href="/" className={!india ? 'on' : ''} role="tab" aria-selected={!india}>World</Link>
      <Link href="/india" className={india ? 'on' : ''} role="tab" aria-selected={india}>India</Link>
    </div>
  );
}
