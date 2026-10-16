'use client';

import React, { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, ChevronRight, Plus, Search } from 'lucide-react';
import {
  catalogKeys,
  deactivateClient,
  deactivateCompetency,
  listClients,
  listCompetencies,
  reactivateClient,
  reactivateCompetency,
  type Client,
  type Competency,
} from '@/lib/api/catalog';
import { QuestionList, QuestionReadList } from '@/components/catalog/QuestionList';
import { trainabilityLabel } from '@/components/catalog/trainability';
import { isAdmin, useSession } from '@/lib/auth/session';
import {
  Button,
  EmptyState,
  ErrorNote,
  InlineConfirm,
  PageHeader,
  StatusTag,
  TableShell,
  TableSkeleton,
  TextInput,
} from '@/components/ui/Ui';
import styles from './page.module.css';

function CatalogContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { user } = useSession();
  const admin = user !== null && isAdmin(user.role);

  const activeTab = searchParams.get('tab') === 'clientes' ? 'clientes' : 'competencias';

  function setTab(tab: 'competencias' | 'clientes') {
    const next = new URLSearchParams(searchParams.toString());
    if (tab === 'competencias') {
      next.delete('tab');
    } else {
      next.set('tab', tab);
    }
    router.replace(`${pathname}${next.toString() ? `?${next.toString()}` : ''}`);
  }

  // La reclutadora sólo lee competencias: las empresas cliente son de Admin (ver clientes/layout).
  // Sin pestañas, y si llega con ?tab=clientes ve competencias, no una pestaña que no es suya.
  if (!admin) return <CompetenciesSection admin={false} />;

  return (
    <>
      <nav className={styles.tabs} aria-label="Pestañas de catálogos">
        <button
          type="button"
          className={`${styles.tab} ${activeTab === 'competencias' ? styles.tabActive : ''}`}
          onClick={() => setTab('competencias')}
          aria-current={activeTab === 'competencias' ? 'page' : undefined}
        >
          Competencias
        </button>
        <button
          type="button"
          className={`${styles.tab} ${activeTab === 'clientes' ? styles.tabActive : ''}`}
          onClick={() => setTab('clientes')}
          aria-current={activeTab === 'clientes' ? 'page' : undefined}
        >
          Empresas cliente
        </button>
      </nav>

      {activeTab === 'competencias' ? <CompetenciesSection admin /> : <ClientsSection />}
    </>
  );
}

function CompetenciesSection({ admin }: { admin: boolean }) {
  const [term, setTerm] = useState('');
  const [showInactiveChoice, setShowInactive] = useState(false);
  // Las dadas de baja no se ofrecen en vacantes nuevas: para quien sólo lee, son ruido.
  const showInactive = admin && showInactiveChoice;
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

        {admin && (
          <label className={styles.toggle}>
            <input
              type="checkbox"
              checked={showInactive}
              onChange={(event) => setShowInactive(event.target.checked)}
            />
            Mostrar las dadas de baja
          </label>
        )}
      </div>

      {competencies.isPending && <TableSkeleton columns={3} rows={8} />}
      {competencies.isError && (
        <ErrorNote onRetry={() => competencies.refetch()}>
          No se pudo cargar el catálogo de competencias.
        </ErrorNote>
      )}

      {competencies.data && filtered.length === 0 && (
        <EmptyState
          title={`Ninguna competencia coincide con "${term}"`}
          body="Probá con parte del nombre, con la categoría, o con el número que tiene en el catálogo."
        />
      )}

      {competencies.data && filtered.length > 0 && (
        <p className={styles.legend}>
          <strong>Entrenable</strong> dice cuánto se puede desarrollar la competencia ya en el
          puesto. Lo que es muy difícil de cambiar tiene que traerlo el candidato.
        </p>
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
                admin={admin}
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
  admin,
  expanded,
  onToggle,
}: {
  competency: Competency;
  admin: boolean;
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
          onClick={onToggle}
          className={styles.disclosure}
          aria-expanded={expanded}
          aria-controls={`competency-questions-${competency.id}`}
        >
          {expanded ? (
            <ChevronDown size={18} aria-hidden />
          ) : (
            <ChevronRight size={18} aria-hidden />
          )}
          <span className={styles.number} data-numeric>
            {competency.number}
          </span>
          <div>
            <span className={styles.name}>{competency.name}</span>
            <span className={styles.definition}>{competency.definition}</span>
          </div>
        </button>

        <div className={styles.rowAside}>
          <Trainability competency={competency} />
          <span className={styles.questionCount} data-numeric>
            {competency.questionCount}{' '}
            {competency.questionCount === 1 ? 'pregunta' : 'preguntas'}
          </span>
          {admin && (
            <InlineConfirm
              trigger={(open) => (
                <Button
                  type="button"
                  variant={competency.active ? 'ghost' : 'secondary'}
                  onClick={open}
                >
                  {competency.active ? 'Dar de baja' : 'Reactivar'}
                </Button>
              )}
              consequence={
                competency.active
                  ? 'La competencia no aparecerá en nuevas vacantes.'
                  : 'La competencia volverá a estar disponible.'
              }
              confirmLabel={competency.active ? 'Dar de baja' : 'Reactivar'}
              pending={toggleActive.isPending}
              onConfirm={() => toggleActive.mutate()}
            />
          )}
        </div>
      </div>

      {failure && <ErrorNote>{failure}</ErrorNote>}

      {expanded && (
        <div id={`competency-questions-${competency.id}`}>
          {admin ? (
            <QuestionList competencyId={competency.id} />
          ) : (
            <QuestionReadList competencyId={competency.id} />
          )}
        </div>
      )}
    </li>
  );
}

/** Siempre presente, con su etiqueta, para que la columna no baile y nunca parezca un estado. */
function Trainability({ competency }: { competency: Competency }) {
  const label = trainabilityLabel(competency.trainabilityCode, competency.trainabilityName);

  return (
    <span
      className={styles.trainability}
      data-testid="trainability"
      title={competency.trainabilityName ?? undefined}
    >
      <span className={styles.trainabilityKey}>Entrenable:</span>{' '}
      {label ?? (
        <>
          <span aria-hidden>—</span>
          <span className="sr-only">sin dato</span>
        </>
      )}
    </span>
  );
}

function ClientsSection() {
  const queryClient = useQueryClient();
  const [term, setTerm] = useState('');
  const [showInactive, setShowInactive] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const clientsQuery = useQuery({
    queryKey: catalogKeys.clients(1, 100),
    queryFn: () => listClients(1, 100),
  });

  const toggleClientActive = useMutation({
    mutationFn: (client: Client) =>
      client.active ? deactivateClient(client.id) : reactivateClient(client.id),
    onSuccess: () => {
      setActionError(null);
      queryClient.invalidateQueries({ queryKey: ['client'] });
    },
    onError: (error: unknown) => {
      const msg = error instanceof Error ? error.message : 'No se pudo cambiar el estado del cliente.';
      setActionError(msg);
    },
  });

  const filtered = useMemo(() => {
    const list = clientsQuery.data ?? [];
    const needle = term.trim().toLowerCase();

    return list.filter((client) => {
      if (!showInactive && !client.active) return false;
      if (!needle) return true;

      return (
        client.name.toLowerCase().includes(needle) ||
        (client.nit && client.nit.toLowerCase().includes(needle)) ||
        (client.contactName && client.contactName.toLowerCase().includes(needle)) ||
        (client.email && client.email.toLowerCase().includes(needle))
      );
    });
  }, [clientsQuery.data, term, showInactive]);

  return (
    <>
      <PageHeader
        title="Catálogo de empresas cliente"
        subtitle="Empresas para las que Assertive realiza procesos de selección. Administrar datos fiscales, personas de contacto e histórico mensual."
        actions={
          <Link href="/catalogos/clientes/nuevo">
            <Button variant="primary">
              <Plus size={15} aria-hidden /> Nueva empresa
            </Button>
          </Link>
        }
      />

      <div className={styles.toolbar}>
        <div className={styles.searchRow}>
          <Search size={18} aria-hidden className={styles.searchIcon} />
          <TextInput
            type="search"
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            placeholder="Buscar por nombre, NIT, contacto o correo"
            aria-label="Buscar empresas cliente"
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

      {actionError && <ErrorNote>{actionError}</ErrorNote>}

      {clientsQuery.isPending && <TableSkeleton columns={6} rows={6} />}
      {clientsQuery.isError && (
        <ErrorNote onRetry={() => clientsQuery.refetch()}>
          No se pudo cargar el catálogo de empresas cliente.
        </ErrorNote>
      )}

      {clientsQuery.data && filtered.length === 0 && (
        <EmptyState
          title={term ? `Ninguna empresa coincide con "${term}"` : 'No hay empresas registradas'}
          body={
            term
              ? 'Probá con otra parte del nombre, NIT o persona de contacto.'
              : 'Podés dar de alta la primera empresa cliente desde el botón superior.'
          }
        />
      )}

      {clientsQuery.data && filtered.length > 0 && (
        <TableShell>
          <thead>
            <tr>
              <th scope="col">Empresa</th>
              <th scope="col">NIT</th>
              <th scope="col">Contacto</th>
              <th scope="col">Teléfono / Correo</th>
              <th scope="col">Vacantes</th>
              <th scope="col">Estado</th>
              <th scope="col">
                <span className="sr-only">Acciones</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((client) => (
              <tr key={client.id}>
                <td>
                  <Link href={`/catalogos/clientes/${client.id}`} className={styles.clientLink}>
                    {client.name}
                  </Link>
                </td>
                <td data-numeric>{client.nit || '—'}</td>
                <td>{client.contactName || '—'}</td>
                <td>
                  <div className={styles.contactInfo}>
                    {client.contactPhone1 && (
                      <span className={styles.contactPhone} data-numeric>
                        {client.contactPhone1}
                      </span>
                    )}
                    {client.contactPhone2 && (
                      <span className={styles.contactPhone} data-numeric>
                        {client.contactPhone2}
                      </span>
                    )}
                    {client.email && <span className={styles.contactEmail}>{client.email}</span>}
                    {!client.contactPhone1 && !client.contactPhone2 && !client.email && '—'}
                  </div>
                </td>
                <td data-numeric>
                  {client.vacancyCount} {client.openCount > 0 ? `(${client.openCount} activas)` : ''}
                </td>
                <td>
                  <StatusTag
                    code={client.active ? 'ACTIVE' : 'INACTIVE'}
                    name={client.active ? 'Activa' : 'De baja'}
                  />
                </td>
                <td>
                  <InlineConfirm
                    trigger={(open) => (
                      <Button
                        type="button"
                        variant={client.active ? 'ghost' : 'secondary'}
                        onClick={open}
                      >
                        {client.active ? 'Dar de baja' : 'Reactivar'}
                      </Button>
                    )}
                    consequence={
                      client.active
                        ? 'La empresa no estará disponible para nuevas vacantes.'
                        : 'La empresa volverá a estar activa.'
                    }
                    confirmLabel={client.active ? 'Dar de baja' : 'Reactivar'}
                    pending={toggleClientActive.isPending}
                    onConfirm={() => toggleClientActive.mutate(client)}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </TableShell>
      )}
    </>
  );
}

export default function CatalogPage() {
  return (
    <Suspense fallback={<TableSkeleton columns={4} rows={6} />}>
      <CatalogContent />
    </Suspense>
  );
}
