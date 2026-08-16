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

/**
 * El nombre del método no aparece en ningún texto que vea un tercero, por decisión legal. Ojo con
 * el título: `page.pdf()` lo copia a los metadatos del documento, así que también viaja dentro de
 * la lámina que se le manda por correo al cliente, aunque no se lea en la hoja.
 */
export const metadata: Metadata = {
  // Tres nombres distintos y no intercambiables: la marca es Assertive Selection, la plataforma
  // es Assertive 360 y el informe es el Assertive 360 Talent Profile.
  title: 'Assertive 360 · Assertive Selection',
  description: 'Assertive 360, la plataforma de selección de talento de Assertive Selection',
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
