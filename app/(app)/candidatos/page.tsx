'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Plus, Search } from 'lucide-react';
import { candidateKeys, searchCandidates } from '@/lib/api/candidate';
import {
  EmptyState,
  PageHeader,
  QueryState,
  RowAction,
  RowActions,
  TableShell,
  TableSkeleton,
  TextInput,
} from '@/components/ui/Ui';
import { Perm } from '@/lib/auth/perm';
import { useCan } from '@/lib/auth/permissions';
import styles from './page.module.css';

/**
 * The shared candidate base. The three recruiters see the same one on purpose: someone who
 * applied for another position months ago is exactly who you want to find.
 *
 * The search term is never sent to the audit log. Logging "what was typed" would turn the audit
 * table into a second store of personal data, and it already records that a search happened.
 */
function CandidatesList() {
  const searchParams = useSearchParams();
  const initialTerm = searchParams.get('q') ?? '';
  const [term, setTerm] = useState(initialTerm);
  const [query, setQuery] = useState(initialTerm);

  // Debounced: the DPI is 13 digits, and one request per keystroke would be thirteen searches
  // for one lookup.
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(term);
      const url = new URL(window.location.href);
      if (term.trim()) url.searchParams.set('q', term.trim());
      else url.searchParams.delete('q');
      window.history.replaceState(null, '', url.pathname + url.search);
    }, 300);
    return () => clearTimeout(timer);
  }, [term]);

  // Registrar es `POST /candidate/create` (CANDIDATE_CREATE).
  const canCreate = useCan()(Perm.candidateCreate);

  const candidates = useQuery({
    queryKey: candidateKeys.search(query),
    queryFn: () => searchCandidates(query),
  });

  return (
    <>
      <PageHeader
        title="Candidatos"
        subtitle="Una persona vive una sola vez en la base, aunque participe en varios procesos. Cada proceso arranca de cero: su historial se llena de nuevo."
        actions={
          canCreate && (
            <Link href="/candidatos/nuevo" className={styles.actionButton}>
              <Plus size={16} aria-hidden />
              Nuevo candidato
            </Link>
          )
        }
      />

      <div className={styles.searchRow}>
        <Search size={18} aria-hidden className={styles.searchIcon} />
        <TextInput
          type="search"
          value={term}
          onChange={(event) => setTerm(event.target.value)}
          placeholder="Buscar por nombre, DPI o correo"
          aria-label="Buscar candidatos"
          className={styles.search}
        />
      </div>

      <QueryState
        query={candidates}
        skeleton={<TableSkeleton columns={4} />}
        errorText="No se pudo buscar. Intentá de nuevo."
        empty={
          <EmptyState
            title={query ? `Nadie coincide con "${query}"` : 'Todavía no hay candidatos'}
            body={
              query
                ? canCreate
                  ? 'Probá con el DPI completo o con parte del nombre. Si es la primera vez que participa, se registra con el botón Nuevo candidato.'
                  : 'Probá con el DPI completo o con parte del nombre.'
                : canCreate
                  ? 'Los candidatos se registran con el botón Nuevo candidato: ahí se les crea la cuenta y se les envía el acceso.'
                  : 'Cuando alguien del equipo registre candidatos, vas a poder buscarlos aquí.'
            }
          />
        }
      >
        {(data) => (
          <TableShell>
            <thead>
              <tr>
                <th scope="col">Nombre</th>
                <th scope="col">DPI</th>
                <th scope="col">Correo</th>
                <th scope="col">Procesos</th>
                <th scope="col" aria-label="Acciones" />
              </tr>
            </thead>
            <tbody>
              {data.map((candidate) => (
                <tr key={candidate.id}>
                  <td>
                    <Link href={`/candidatos/${candidate.id}`} className={styles.name}>
                      {candidate.fullName}
                    </Link>
                    {!candidate.active && <span className={styles.inactive}>inactivo</span>}
                  </td>
                  {/* Sólo los últimos cuatro: alcanzan para saber cuál de dos nombres parecidos es
                      cuál, y no son el documento de nadie. El completo está en su ficha. */}
                  <td className={styles.muted} data-numeric>
                    ⋯{candidate.nationalIdLast4}
                  </td>
                  <td className={styles.muted}>{candidate.email}</td>
                  <td>
                    <span data-numeric>{candidate.applicationCount}</span>
                    {candidate.openCount > 0 && (
                      <span className={styles.open}> · {candidate.openCount} en curso</span>
                    )}
                  </td>
                  <td>
                    <RowActions>
                      <RowAction href={`/candidatos/${candidate.id}`} primary>
                        Ver expediente
                      </RowAction>
                    </RowActions>
                  </td>
                </tr>
              ))}
            </tbody>
          </TableShell>
        )}
      </QueryState>
    </>
  );
}

export default function CandidatesPage() {
  return (
    <Suspense fallback={null}>
      <CandidatesList />
    </Suspense>
  );
}
