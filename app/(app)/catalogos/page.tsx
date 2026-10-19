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
import { QuestionList, QuestionReadList, type UnsavedEdit } from '@/components/catalog/QuestionList';
import { trainabilityLabel } from '@/components/catalog/trainability';
import { Perm } from '@/lib/auth/perm';
import { useCan } from '@/lib/auth/permissions';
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
  const can = useCan();

  // Leer las dos pestañas pide CATALOG_READ (lo pide el layout). Escribir, cada endpoint lo suyo:
  // competencias y sus preguntas, y dar de baja o reactivar empresas, CATALOG_MANAGE; crear y
  // editar empresas, CLIENT_MANAGE.
  const managesCatalog = can(Perm.catalogManage);
  const managesClients = can(Perm.clientManage);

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

  // Título y subtítulo arriba de las pestañas: dicen qué se hace en la pestaña abierta, y con qué
  // puede esta persona.
  return (
    <>
      {activeTab === 'competencias' ? (
        <PageHeader
          title="Catálogos"
          subtitle={
            managesCatalog
              ? 'Cargá las preguntas de entrevista de cada competencia: sin ellas la reclutadora califica sin saber qué preguntar. Cada vacante copia sus competencias al crearse, así que editar aquí no cambia una evaluación en curso.'
              : 'Consultá qué evalúa cada competencia antes de elegirla para una vacante. Abrí cualquiera para leer la definición completa y las preguntas de entrevista.'
          }
        />
      ) : (
        <PageHeader
          title="Catálogos"
          subtitle={
            managesClients
              ? 'Empresas para las que Assertive hace procesos de selección: datos fiscales, contacto e histórico mensual.'
              : 'Empresas para las que Assertive hace procesos de selección. Abrí cualquiera para ver su contacto y su histórico mensual.'
          }
          actions={
            managesClients && (
              <Link href="/catalogos/clientes/nuevo">
                <Button variant="primary">
                  <Plus size={15} aria-hidden /> Nueva empresa
                </Button>
              </Link>
            )
          }
        />
      )}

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

      {activeTab === 'competencias' ? (
        <CompetenciesSection canManage={managesCatalog} />
      ) : (
        <ClientsSection canCreate={managesClients} canToggleActive={managesCatalog} />
      )}
    </>
  );
}

function CompetenciesSection({ canManage }: { canManage: boolean }) {
  const [term, setTerm] = useState('');
  const [showInactiveChoice, setShowInactive] = useState(false);
  // Las dadas de baja no se ofrecen en vacantes nuevas: para quien sólo lee, son ruido.
  const showInactive = canManage && showInactiveChoice;
  const [expanded, setExpanded] = useState<number | null>(null);
  const [onlyMissingChoice, setOnlyMissing] = useState(false);
  // Cargar preguntas es de quien administra el catálogo; a quien sólo lee, el filtro no le sirve.
  const onlyMissing = canManage && onlyMissingChoice;

  const competencies = useQuery({
    queryKey: catalogKeys.competencies(showInactive),
    queryFn: () => listCompetencies(showInactive),
  });

  const missingCount = useMemo(
    () => (competencies.data ?? []).filter((competency) => competency.questionCount === 0).length,
    [competencies.data],
  );

  const filtered = useMemo(() => {
    const needle = fold(term.trim()).replace(/^#/, '');

    return (competencies.data ?? []).filter((competency) => {
      // La fila abierta no se va del filtro: al cargarle la primera pregunta desaparecía
      // mientras quien la editaba seguía escribiendo.
      if (onlyMissing && competency.questionCount > 0 && competency.id !== expanded) return false;
      if (!needle) return true;

      return (
        String(competency.number) === needle ||
        fold(competency.name).includes(needle) ||
        fold(competency.categoryName).includes(needle) ||
        fold(competency.definition).includes(needle)
      );
    });
  }, [competencies.data, term, onlyMissing, expanded]);

  const byCategory = useMemo(() => {
    const groups = new Map<string, Competency[]>();
    for (const competency of filtered) {
      groups.set(competency.categoryName, [...(groups.get(competency.categoryName) ?? []), competency]);
    }
    return [...groups.entries()];
  }, [filtered]);

  return (
    <>
      <div className={styles.toolbar}>
        <div className={styles.searchRow}>
          <Search size={18} aria-hidden className={styles.searchIcon} />
          <TextInput
            type="search"
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            id={SEARCH_ID}
            placeholder="Buscar por nombre, número, categoría o definición"
            aria-label="Buscar competencias"
            className={styles.search}
          />
        </div>

        {canManage && (
          <div className={styles.toggles}>
            {(missingCount > 0 || onlyMissing) && (
              <label className={styles.toggle}>
                <input
                  type="checkbox"
                  checked={onlyMissing}
                  onChange={(event) => setOnlyMissing(event.target.checked)}
                  aria-label={`Sólo las que no tienen preguntas (${missingCount})`}
                />
                Sólo las que no tienen preguntas
                <span className={styles.toggleCount} data-numeric aria-hidden>
                  {missingCount}
                </span>
              </label>
            )}
            <label className={styles.toggle}>
              <input
                type="checkbox"
                checked={showInactive}
                onChange={(event) => setShowInactive(event.target.checked)}
              />
              Mostrar las dadas de baja
            </label>
          </div>
        )}
      </div>

      {competencies.isPending && <TableSkeleton columns={3} rows={8} />}
      {competencies.isError && (
        <ErrorNote onRetry={() => competencies.refetch()}>
          No se pudo cargar el catálogo de competencias.
        </ErrorNote>
      )}

      {competencies.data && competencies.data.length === 0 && (
        <EmptyState
          title="El catálogo todavía no tiene competencias"
          body={
            canManage
              ? 'No hay competencias cargadas. Revisá la carga inicial del método con soporte técnico.'
              : 'Cuando estén cargadas vas a poder consultarlas aquí.'
          }
        />
      )}

      {competencies.data && competencies.data.length > 0 && filtered.length === 0 && term.trim() !== '' && (
        <EmptyState
          title={
            onlyMissing
              ? `Ninguna competencia sin preguntas coincide con "${term}"`
              : `Ninguna competencia coincide con "${term}"`
          }
          body={
            onlyMissing
              ? 'Probá con otra búsqueda o desmarcá "Sólo las que no tienen preguntas".'
              : 'Probá con parte del nombre, del número, de la categoría o de la definición.'
          }
        />
      )}

      {competencies.data && competencies.data.length > 0 && filtered.length === 0 && term.trim() === '' && onlyMissing && (
        <EmptyState
          title="Todas las competencias tienen preguntas"
          body="Desmarcá el filtro para ver el catálogo completo."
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
                canManage={canManage}
                expanded={expanded === competency.id}
                onToggle={() => setExpanded(expanded === competency.id ? null : competency.id)}
                onDeactivated={() => {
                  // Con las dadas de baja ocultas la fila desaparece y el foco quedaba en la nada.
                  if (!showInactive) {
                    setExpanded(null);
                    document.getElementById(SEARCH_ID)?.focus();
                  }
                }}
              />
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

const SEARCH_ID = 'competency-search';

/** Minúsculas y sin tildes: "comunicacion" encuentra "Comunicación". */
function fold(text: string) {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function CompetencyRow({
  competency,
  canManage,
  expanded,
  onToggle,
  onDeactivated,
}: {
  competency: Competency;
  canManage: boolean;
  expanded: boolean;
  onToggle: () => void;
  onDeactivated: () => void;
}) {
  const queryClient = useQueryClient();
  const [failure, setFailure] = useState<string | null>(null);
  // Vive en la fila y no en la pregunta: cerrar la fila mientras se guarda desmonta la pregunta,
  // y un error ahí no lo vería nadie. Uno por pregunta, con el texto para que no se pierda: el
  // guardado de otra pregunta no lo borra y una segunda falla no pisa la primera.
  const [unsaved, setUnsaved] = useState<ReadonlyMap<number, UnsavedEdit>>(new Map());

  const markUnsaved = (questionId: number, edit: UnsavedEdit) =>
    setUnsaved((previous) => new Map(previous).set(questionId, edit));

  const markSaved = (questionId: number) =>
    setUnsaved((previous) => {
      if (!previous.has(questionId)) return previous;
      const next = new Map(previous);
      next.delete(questionId);
      return next;
    });
  const definitionId = `competency-definition-${competency.id}`;

  const toggleActive = useMutation({
    mutationFn: () =>
      competency.active ? deactivateCompetency(competency.id) : reactivateCompetency(competency.id),
    onSuccess: () => {
      setFailure(null);
      if (competency.active) onDeactivated();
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
          // Sólo con la fila abierta: cerrada, el panel no existe y la definición ya no se anuncia
          // en cada botón de la lista.
          aria-controls={expanded ? `competency-questions-${competency.id}` : undefined}
          // El nombre accesible es el de la competencia, no la definición entera: con ella dentro,
          // un lector de pantalla leía un párrafo por cada botón de la lista.
          aria-label={`${competency.name}, número ${competency.number}${competency.active ? '' : ', dada de baja'}`}
          aria-describedby={expanded ? definitionId : undefined}
        >
          {expanded ? (
            <ChevronDown size={18} aria-hidden />
          ) : (
            <ChevronRight size={18} aria-hidden />
          )}
          <span className={styles.number} data-numeric>
            {competency.number}
          </span>
          <span className={styles.text}>
            <span className={styles.nameLine}>
              <span className={styles.name}>{competency.name}</span>
              {!competency.active && <span className={styles.inactiveTag}>Dada de baja</span>}
            </span>
            <span
              id={definitionId}
              className={expanded ? styles.definition : `${styles.definition} ${styles.definitionClamped}`}
            >
              {competency.definition}
            </span>
          </span>
        </button>

        <div className={styles.rowAside}>
          <Trainability competency={competency} />
          <span className={styles.questionCount} data-numeric>
            {competency.questionCount}{' '}
            {competency.questionCount === 1 ? 'pregunta' : 'preguntas'}
          </span>
        </div>
      </div>

      {/* Sólo con la fila cerrada: abierta, cada pregunta ya dice "No se guardó" junto al campo. */}
      {!expanded && unsaved.size > 0 && (
        <div className={styles.rowNote}>
          <ErrorNote onRetry={() => setUnsaved(new Map())} retryLabel="Descartar">
            {unsaved.size === 1
              ? 'No se guardó el cambio a una pregunta. Lo que escribiste: '
              : `No se guardaron cambios a ${unsaved.size} preguntas. Lo que escribiste: `}
            {[...unsaved.values()]
              .sort((a, b) => a.position - b.position)
              .map((edit) => `pregunta ${edit.position}, “${edit.text}”`)
              .join('; ')}
          </ErrorNote>
        </div>
      )}

      {expanded && (
        <div id={`competency-questions-${competency.id}`} className={styles.panel}>
          {canManage ? (
            <>
              <QuestionList
                competencyId={competency.id}
                unsaved={unsaved}
                onSaveFailed={markUnsaved}
                onSaved={markSaved}
              />

              {/* Dentro de la fila abierta, lejos del clic que la abre: dar de baja es raro y
                  no debería competir con leer. */}
              <div className={styles.panelFooter}>
                <InlineConfirm
                  trigger={(open) => (
                    <Button
                      type="button"
                      variant={competency.active ? 'ghost' : 'secondary'}
                      onClick={open}
                    >
                      {competency.active ? 'Dar de baja la competencia' : 'Reactivar la competencia'}
                    </Button>
                  )}
                  consequence={
                    competency.active
                      ? 'La competencia no aparecerá en nuevas vacantes. Las que ya la tienen no cambian.'
                      : 'La competencia volverá a estar disponible para nuevas vacantes.'
                  }
                  confirmLabel={competency.active ? 'Dar de baja' : 'Reactivar'}
                  pending={toggleActive.isPending}
                  onConfirm={() => toggleActive.mutate()}
                />
                {failure && <ErrorNote>{failure}</ErrorNote>}
              </div>
            </>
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

function ClientsSection({
  canCreate,
  canToggleActive,
}: {
  /** POST /client: CLIENT_MANAGE. */
  canCreate: boolean;
  /** DELETE /client/{id} y POST /client/{id}/reactivate: CATALOG_MANAGE. */
  canToggleActive: boolean;
}) {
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
              : canCreate
                ? 'Podés dar de alta la primera empresa cliente desde el botón superior.'
                : 'Cuando alguien del equipo registre una empresa, vas a verla aquí.'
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
              {canToggleActive && (
                <th scope="col">
                  <span className="sr-only">Acciones</span>
                </th>
              )}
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
                {canToggleActive && (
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
                )}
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
