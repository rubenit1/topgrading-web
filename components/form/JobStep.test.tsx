// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { JobStep } from './JobStep';
import * as formApi from '@/lib/api/form';
import { ApiError } from '@/lib/api/client';
import { ErrorCode } from '@/lib/api/problem';
import type { FormJob } from '@/lib/api/form';

const saved = (sortOrder: number, startDate: string, endDate: string | null, positionName: string, companyName: string): FormJob => ({
  id: sortOrder,
  sortOrder,
  companyName,
  positionName,
  startDate,
  endDate,
  monthlySalary: 5000,
  leavingReasonCode: endDate ? 'A' : 'N',
  supervisorRatingCode: '5',
  supervisorName: 'Jefa Anterior',
  supervisorTitle: 'Gerente',
  supervisorPhone: '5555-5555',
  supervisorEmail: null,
});

const first = saved(1, '2024-06-01', '2026-06-01', 'Analista', 'Banco X');

describe('JobStep: empleos que se superponen', () => {
  beforeEach(() => {
    vi.spyOn(formApi, 'getFormCatalog').mockImplementation(async (name: string) =>
      name === 'LEAVING_REASON'
        ? [
            { code: 'A', name: 'Mejor oferta', extra: null, sortOrder: 1 },
            { code: 'N', name: 'Aún laborando', extra: null, sortOrder: 2 },
          ]
        : [{ code: '5', name: 'Excelente', extra: null, sortOrder: 1 }],
    );
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  function renderStep(job: FormJob, history: FormJob[]) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const onNext = vi.fn();
    const onSaved = vi.fn();
    render(
      <QueryClientProvider client={client}>
        <JobStep
          applicationId={7}
          sortOrder={job.sortOrder}
          total={2}
          job={job}
          history={history}
          onSaved={onSaved}
          onBack={() => {}}
          onNext={onNext}
        />
      </QueryClientProvider>,
    );
    return { onNext, onSaved };
  }

  const save = async () => {
    await screen.findByText('Mejor oferta');
    fireEvent.click(screen.getByRole('button', { name: 'Guardar y continuar' }));
  };

  it('no envía el caso de la propietaria y dice junto a "Desde" con qué empleo choca', async () => {
    const saveSpy = vi.spyOn(formApi, 'saveJob').mockResolvedValue({ message: 'Saved.' });
    const second = saved(2, '2025-08-01', '2026-08-01', 'Cajero', 'Tienda Y');

    renderStep(second, [first]);
    await save();

    const alert = await screen.findByText(
      'Se superpone con «Analista en Banco X» (jun 2024 a jun 2026). Revise las fechas.',
    );
    // Junto al campo que choca: dentro del bloque de "Desde", no al pie del formulario.
    expect(alert.closest('[data-error="true"]')?.textContent).toContain('Desde');
    expect(saveSpy).not.toHaveBeenCalled();
  });

  it('guarda cuando el siguiente empleo empieza el mes en que terminó el anterior', async () => {
    const saveSpy = vi.spyOn(formApi, 'saveJob').mockResolvedValue({ message: 'Saved.' });
    const second = saved(2, '2025-08-01', '2026-08-01', 'Cajero', 'Tienda Y');

    const { onNext } = renderStep(second, [first]);
    await screen.findByText('Mejor oferta');

    fireEvent.change(screen.getByLabelText('Desde: año'), { target: { value: '2026' } });
    fireEvent.change(screen.getByLabelText('Desde: mes'), { target: { value: '06' } });
    await save();

    await waitFor(() => expect(saveSpy).toHaveBeenCalled());
    expect(saveSpy.mock.calls[0][2].startDate).toBe('2026-06-01');
    await waitFor(() => expect(onNext).toHaveBeenCalled());
  });

  it('no compara el empleo con su propia versión guardada', async () => {
    const saveSpy = vi.spyOn(formApi, 'saveJob').mockResolvedValue({ message: 'Saved.' });

    // El historial trae este mismo empleo (posición 1) con las mismas fechas.
    renderStep(first, [first]);
    await save();

    await waitFor(() => expect(saveSpy).toHaveBeenCalled());
  });

  it('un empleo actual choca con el que se registra dentro de su periodo', async () => {
    const saveSpy = vi.spyOn(formApi, 'saveJob').mockResolvedValue({ message: 'Saved.' });
    const current = saved(1, '2024-06-01', null, 'Analista', 'Banco X');
    const second = saved(2, '2025-08-01', '2026-02-01', 'Cajero', 'Tienda Y');

    renderStep(second, [current]);
    await save();

    await screen.findByText(
      'Se superpone con «Analista en Banco X» (jun 2024 a la fecha). Revise las fechas.',
    );
    expect(saveSpy).not.toHaveBeenCalled();
  });

  it('si el servidor responde 42204 lo dice junto a las fechas, no como un fallo de conexión', async () => {
    vi.spyOn(formApi, 'saveJob').mockRejectedValue(
      new ApiError(422, ErrorCode.jobDatesOverlap, 'Unprocessable', 'Those dates overlap job 1.'),
    );
    const second = saved(2, '2026-07-01', '2026-08-01', 'Cajero', 'Tienda Y');

    const { onSaved, onNext } = renderStep(second, [first]);
    await save();

    const alert = await screen.findByText(
      'Estas fechas se superponen con otro empleo de su historial. Revise las fechas.',
    );
    expect(alert.closest('[data-error="true"]')?.textContent).toContain('Desde');
    expect(screen.queryByText(/Revise su conexión/)).toBeNull();
    // El historial local estaba viejo: se relee para que la regla local nombre el empleo.
    expect(onSaved).toHaveBeenCalled();
    expect(onNext).not.toHaveBeenCalled();
  });

  it('si lo que choca es el fin, el mensaje va junto a "Hasta"', async () => {
    const saveSpy = vi.spyOn(formApi, 'saveJob').mockResolvedValue({ message: 'Saved.' });
    // Envuelve entero al primero: empieza antes y termina después.
    const wide = saved(2, '2020-01-01', '2026-08-01', 'Cajero', 'Tienda Y');

    renderStep(wide, [first]);
    await save();

    const alert = await screen.findByText(
      'Se superpone con «Analista en Banco X» (jun 2024 a jun 2026). Revise las fechas.',
    );
    expect(alert.closest('[data-error="true"]')?.textContent).toContain('Hasta');
    expect(saveSpy).not.toHaveBeenCalled();
  });
});
