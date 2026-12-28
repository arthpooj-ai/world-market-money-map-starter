import './globals.css';
import type { Metadata } from 'next';
export const metadata: Metadata = { title: 'World Market Money Map', description: 'World stock markets by market cap, and where money is flowing. Analysis only, not financial advice.' };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (<html lang="en"><body>{children}</body></html>);
}
