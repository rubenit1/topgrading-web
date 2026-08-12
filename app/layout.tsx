import type { Metadata } from 'next';
import { Geist } from 'next/font/google';
import './globals.css';
import { Providers } from '@/components/providers/Providers';

const geist = Geist({ variable: '--font-sans', subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'Topgrading — Assertive Selection',
  description: 'Plataforma de selección por metodología Topgrading',
  // Candidates fill the form on their phone; nothing here should be indexed either way.
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es">
      <body className={geist.variable}>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
