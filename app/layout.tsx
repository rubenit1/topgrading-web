import type { Metadata } from 'next';
import { GeistSans } from 'geist/font/sans';
import './globals.css';

/**
 * La tipografía va autoalojada, no por `next/font/google`.
 *
 * Con Google, cada compilación en frío sale a internet a descargarla: con la caché de `.next`
 * borrada el build pasó de 4 segundos a 3.8 minutos, reintentando contra un socket TLS que se
 * caía. En el pipeline eso significa que un despliegue depende de que Google responda, y en el
 * contenedor, de que la máquina que construye tenga salida a internet.
 */
import { Providers } from '@/components/providers/Providers';

export const metadata: Metadata = {
  title: 'Topgrading — Assertive Selection',
  description: 'Plataforma de selección por metodología Topgrading',
  // Candidates fill the form on their phone; nothing here should be indexed either way.
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es">
      <body className={GeistSans.variable}>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
