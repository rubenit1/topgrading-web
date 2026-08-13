'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Plus, Search } from 'lucide-react';
import { candidateKeys, searchCandidates } from '@/lib/api/candidate';
import { Button, EmptyState, ErrorNote, PageHeader, TableShell, TableSkeleton, TextInput } from '@/components/ui/Ui';
import { CreateCandidateModal } from './CreateCandidateModal';
import styles from './page.module.css';

/**
 * The shared candidate base. The three recruiters see the same one on purpose: someone who
 * applied for another position months ago is exactly who you want to find.
 *
 * The search term is never sent to the audit log. Logging "what was typed" would turn the audit
 * table into a second store of personal data, and it already records that a search happened.
 */
export default function CandidatesPage() {
  const [term, setTerm] = useState('');
  const [query, setQuery] = useState('');
  const [createOpen, setCreateOpen] = useState(false);

  // Debounced: the DPI is 13 digits, and one request per keystroke would be thirteen searches
  // for one lookup.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(term), 300);
    return () => clearTimeout(timer);
  }, [term]);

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
          <Button variant="primary" onClick={() => setCreateOpen(true)}>
            <Plus size={16} aria-hidden />
            Nuevo candidato
          </Button>
        }
      />

      {createOpen && <CreateCandidateModal onDone={() => setCreateOpen(false)} />}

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

      {candidates.isPending && <TableSkeleton columns={4} />}

      {candidates.isError && <ErrorNote>No se pudo buscar. Intentá de nuevo.</ErrorNote>}

      {candidates.data?.length === 0 && (
        <EmptyState
          title={query ? `Nadie coincide con "${query}"` : 'Todavía no hay candidatos'}
          body={
            query
              ? 'Probá con el DPI completo o con parte del nombre. Si es la primera vez que participa, se inscribe desde la vacante.'
              : 'Los candidatos se inscriben desde una vacante: ahí se les crea la cuenta y se les envía el acceso.'
          }
        />
      )}

      {candidates.data && candidates.data.length > 0 && (
        <TableShell>
          <thead>
            <tr>
              <th scope="col">Nombre</th>
              <th scope="col">DPI</th>
              <th scope="col">Correo</th>
              <th scope="col">Procesos</th>
            </tr>
          </thead>
          <tbody>
            {candidates.data.map((candidate) => (
              <tr key={candidate.id}>
                <td>
                  <Link href={`/candidatos/${candidate.id}`} className={styles.name}>
                    {candidate.fullName}
                  </Link>
                  {!candidate.active && <span className={styles.inactive}>inactivo</span>}
                </td>
                <td data-numeric className={styles.muted}>
                  {candidate.nationalId}
                </td>
                <td className={styles.muted}>{candidate.email}</td>
                <td>
                  <span data-numeric>{candidate.applicationCount}</span>
                  {candidate.openCount > 0 && (
                    <span className={styles.open}> · {candidate.openCount} en curso</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </TableShell>
      )}
    </>
  );
}
