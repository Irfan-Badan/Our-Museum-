import type { Metadata, Viewport } from 'next';
import { Cormorant_Garamond, Inter, Pinyon_Script } from 'next/font/google';
import { config } from '@/lib/config';
import './globals.css';

const serif = Cormorant_Garamond({ subsets: ['latin'], weight: ['300', '400', '500', '600'], style: ['normal', 'italic'], variable: '--serif' });
const sans = Inter({ subsets: ['latin'], variable: '--sans' });
const script = Pinyon_Script({ subsets: ['latin'], weight: '400', variable: '--script' });

export const metadata: Metadata = {
  title: `${config.title} · For ${config.herName}`,
  description: `A private museum, from ${config.myName} to ${config.herName}.`,
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: '#1d2025',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${serif.variable} ${sans.variable} ${script.variable}`}>
      <body>{children}</body>
    </html>
  );
}
