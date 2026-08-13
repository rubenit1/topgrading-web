'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, ChevronRight, Search } from 'lucide-react';
import {
  catalogKeys,
  deactivateCompetency,
  listCompetencies,
  reactivateCompetency,
  type Competency,
} from '@/lib/api/catalog';
import { QuestionList } from '@/components/catalog/QuestionList';
import {
  Button,
  EmptyState,
  ErrorNote,
  InlineConfirm,
  PageHeader,
  TableSkeleton,
  TextInput,
} from '@/components/ui/Ui';
import styles from './page.module.css';

/**
 * The competency catalogue: 50 entries shared by every vacancy, and the questions that belong to
 * each one. Admin only, and the API says so too.
 *
 * A vacancy copies its competencies at creation, so editing one here never rewrites an evaluation
 * already under way. That is what makes this screen safe to use during a live process — and it is
 * worth saying on the page, because it is not obvious.
 */
export default function CatalogPage() {
  const [term, setTerm] = useState('');
  const [showInactive, setShowInactive] = useState(false);
  const [expanded, setExpanded] = useState<number | null>(null);

  const competencies = useQuery({
    queryKey: catalogKeys.competencies(showInactive),
    queryFn: () => listCompetencies(showInactive),
  });

  const filtered = useMemo(() => {
    const needle = term.trim().toLowerCase();
    if (!needle) return competencies.data ?? [];

    return (competencies.data ?? []).filter(
      (competency) =>
        competency.name.toLowerCase().includes(needle) ||
        competency.categoryName.toLowerCase().includes(needle) ||
        String(competency.number) === needle,
    );
  }, [competencies.data, term]);

  const byCategory = useMemo(() => {
    const groups = new Map<string, Competency[]>();
    for (const competency of filtered) {
      groups.set(competency.categoryName, [...(groups.get(competency.categoryName) ?? []), competency]);
    }
    return [...groups.entries()];
  }, [filtered]);

  return (
    <>
      <PageHeader
        title="Catálogo de competencias"
        subtitle="Es único y compartido por todas las vacantes. Cada vacante copia sus competencias al crearse, así que editar aquí no altera una evaluación que ya esté en curso."
      />

      <div className={styles.toolbar}>
        <div className={styles.searchRow}>
          <Search size={18} aria-hidden className={styles.searchIcon} />
          <TextInput
            type="search"
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            placeholder="Buscar por nombre, categoría o número"
            aria-label="Buscar competencias"
            className={styles.search}
          />
        </div>

        <label className={styles.toggle}>
          <input
            type="checkbox"
            checked={showInactive}
            onChange={(event) => setShowInactive(event.target.checked)}
          />
          Mostrar las dadas de baja
        </label>
      </div>

      {competencies.isPending && <TableSkeleton columns={3} rows={8} />}
      {competencies.isError && <ErrorNote>No se pudo cargar el catálogo.</ErrorNote>}

      {competencies.data && filtered.length === 0 && (
        <EmptyState
          title={`Ninguna competencia coincide con "${term}"`}
          body="Probá con parte del nombre, con la categoría, o con el número que tiene en el catálogo."
        />
      )}

      {byCategory.map(([category, list]) => (
        <section key={category} className={styles.group}>
          <h2 className={styles.groupTitle}>
            {category} <span className={styles.groupCount}>{list.length}</span>
          </h2>

          <ul className={styles.rows}>
            {list.map((competency) => (
              <CompetencyRow
                key={competency.id}
                competency={competency}
                expanded={expanded === competency.id}
                onToggle={() => setExpanded(expanded === competency.id ? null : competency.id)}
              />
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

function CompetencyRow({
  competency,
  expanded,
  onToggle,
}: {
  competency: Competency;
  expanded: boolean;
  onToggle: () => void;
}) {
  const queryClient = useQueryClient();
  const [failure, setFailure] = useState<string | null>(null);

  const toggleActive = useMutation({
    mutationFn: () =>
      competency.active ? deactivateCompetency(competency.id) : reactivateCompetency(competency.id),
    onSuccess: () => {
      setFailure(null);
      queryClient.invalidateQueries({ queryKey: ['competency'] });
    },
    onError: () => setFailure('No se pudo cambiar el estado de la competencia.'),
  });

  return (
    <li className={competency.active ? styles.row : `${styles.row} ${styles.rowInactive}`}>
      <div className={styles.rowMain}>
        <button
          type="button"
          className={styles.disclosure}
          aria-expanded={expanded}
          onClick={onToggle}
        >
          {expanded ? <ChevronDown size={16} aria-hidden /> : <ChevronRight size={16} aria-hidden />}
          <span className={styles.number} data-numeric>
            {competency.number}
          </span>
          <span className={styles.name}>
            {competency.name}
            <span className={styles.definition}>{competency.definition}</span>
          </span>
        </button>

        <div className={styles.rowAside}>
          <span className={styles.questionCount} data-numeric>
            {competency.questionCount === 0
              ? 'sin preguntas'
              : `${competency.questionCount} ${competency.questionCount === 1 ? 'pregunta' : 'preguntas'}`}
          </span>
          {competency.trainabilityName && (
            <span className={styles.trainability}>{competency.trainabilityName}</span>
          )}
          {competency.active ? (
            <InlineConfirm
              trigger={(openConfirm) => (
                <Button variant="ghost" onClick={openConfirm}>
                  Dar de baja
                </Button>
              )}
              consequence={`Dar de baja la competencia "${competency.name}". Las vacantes existentes conservarán su copia y se podrá reactivar después.`}
              confirmLabel="Dar de baja"
              pending={toggleActive.isPending}
              onConfirm={() => toggleActive.mutate()}
            />
          ) : (
            <Button
              variant="secondary"
              loading={toggleActive.isPending}
              onClick={() => toggleActive.mutate()}
            >
              Reactivar
            </Button>
          )}
        </div>
      </div>

      {failure && <ErrorNote>{failure}</ErrorNote>}
      {expanded && <QuestionList competencyId={competency.id} />}
    </li>
  );
}
