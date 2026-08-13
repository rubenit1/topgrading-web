import type { ReactNode } from 'react';
import Image from 'next/image';
import { formatDate } from '@/lib/snapshot/geometry';

/**
 * The printable frame wrapper with standard sheet layout and footer.
 */
export function SheetFrame({
  className = 'sheet',
  ready,
  name,
  detail,
  generatedOn,
  footerLabel,
  children,
}: {
  className?: string;
  ready: boolean;
  name: string;
  detail?: boolean | number;
  generatedOn: string;
  footerLabel: string;
  children: ReactNode;
}) {
  return (
    <article
      className={className}
      data-detail={
        typeof detail === 'number'
          ? String(detail)
          : detail != null
            ? (detail ? 'true' : 'false')
            : undefined
      }
      data-sheet-ready={ready ? 'true' : 'false'}
      data-sheet-name={name}
    >
      <div className="sheetBody">{children}</div>

      <footer className="sheetFoot">
        <span className="sheetFootBrand">
          <Image src="/assertive-mark.png" alt="" width={124} height={131} aria-hidden />
          Assertive Selection · {footerLabel}
        </span>
        <span>Generado el {formatDate(generatedOn)}</span>
      </footer>
    </article>
  );
}
