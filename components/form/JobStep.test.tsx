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

  /** Lo que hace el candidato con los selects: primero el año, luego el mes. */
  const setMonth = (label: 'Desde' | 'Hasta', month: string) => {
    const [year, mm] = month.split('-');
    fireEvent.change(screen.getByLabelText(`${label}: año`), { target: { value: year } });
    fireEvent.change(screen.getByLabelText(`${label}: mes`), { target: { value: mm } });
  };

  /**
   * Un empleo ya guardado con fechas que no chocan con nada, para que lo que se prueba sean las
   * fechas que el candidato escribe ahora: las guardadas sin cambiar no se comparan.
   */
  const draft = (endDate: string | null = '2011-01-01') =>
    saved(2, '2010-01-01', endDate, 'Cajero', 'Tienda Y');

  const OWNER_MESSAGE =
    'Se superpone con «Analista en Banco X» (jun 2024 a jun 2026). Revise las fechas.';

  it('no envía el caso de la propietaria y dice junto a "Desde" con qué empleo choca', async () => {
    const saveSpy = vi.spyOn(formApi, 'saveJob').mockResolvedValue({ message: 'Saved.' });

    renderStep(draft(), [first]);
    await screen.findByText('Mejor oferta');
    setMonth('Desde', '2025-08');
    setMonth('Hasta', '2026-08');
    await save();

    const alert = await screen.findByText(OWNER_MESSAGE);
    // Junto al campo que choca: dentro del bloque de "Desde", no al pie del formulario.
    expect(alert.closest('[data-error="true"]')?.textContent).toContain('Desde');
    expect(saveSpy).not.toHaveBeenCalled();
  });

  it('en el teléfono el error se ve: enfoca "Desde" y lo repite junto al botón', async () => {
    vi.spyOn(formApi, 'saveJob').mockResolvedValue({ message: 'Saved.' });

    renderStep(draft(), [first]);
    await screen.findByText('Mejor oferta');
    setMonth('Desde', '2025-08');
    setMonth('Hasta', '2026-08');
    (document.activeElement as HTMLElement | null)?.blur();
    await save();

    await screen.findByText(OWNER_MESSAGE);
    // Enfocar el select es lo que desplaza la pantalla hasta el mensaje.
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Desde: mes')));
    expect(screen.getByText('Revise las fechas: se superponen con otro empleo.')).toBeDefined();
    // El año también apunta al mensaje para un lector de pantalla.
    const year = screen.getByLabelText('Desde: año');
    expect(year.getAttribute('aria-invalid')).toBe('true');
    expect(year.getAttribute('aria-describedby')).toBe(errorIdOf(OWNER_MESSAGE));
  });

  it('guarda cuando el siguiente empleo empieza el mes en que terminó el anterior', async () => {
    const saveSpy = vi.spyOn(formApi, 'saveJob').mockResolvedValue({ message: 'Saved.' });

    const { onNext } = renderStep(draft(), [first]);
    await screen.findByText('Mejor oferta');
    setMonth('Desde', '2026-06');
    setMonth('Hasta', '2026-08');
    await save();

    await waitFor(() => expect(saveSpy).toHaveBeenCalled());
    expect(saveSpy.mock.calls[0][2].startDate).toBe('2026-06-01');
    await waitFor(() => expect(onNext).toHaveBeenCalled());
  });

  it('no compara el empleo con su propia versión guardada', async () => {
    const saveSpy = vi.spyOn(formApi, 'saveJob').mockResolvedValue({ message: 'Saved.' });

    // El historial trae este mismo empleo (posición 1); se corrigen las fechas sin chocar con nada.
    renderStep(first, [first]);
    await screen.findByText('Mejor oferta');
    setMonth('Hasta', '2026-07');
    await save();

    await waitFor(() => expect(saveSpy).toHaveBeenCalled());
  });

  it('con un traslape viejo se puede recorrer el historial sin cambiar fechas, pero no moverlas a otro choque', async () => {
    // Guardados antes de la regla: el 2 cae dentro del 1. Del empleo sólo se sale guardando, así
    // que el 1 (correcto) y el 2 sin tocar tienen que guardarse, o el candidato queda trabado.
    const legacy = saved(2, '2025-08-01', '2026-08-01', 'Cajero', 'Tienda Y');
    const saveSpy = vi.spyOn(formApi, 'saveJob').mockResolvedValue({ message: 'Saved.' });

    const one = renderStep(first, [first, legacy]);
    await save();
    await waitFor(() => expect(one.onNext).toHaveBeenCalled());
    cleanup();

    const two = renderStep(legacy, [first, legacy]);
    await save();
    await waitFor(() => expect(two.onNext).toHaveBeenCalled());
    cleanup();
    expect(saveSpy).toHaveBeenCalledTimes(2);

    // Si cambia las fechas, se comparan: moverlo dentro del 1 sigue sin guardarse.
    renderStep(legacy, [first, legacy]);
    await screen.findByText('Mejor oferta');
    setMonth('Desde', '2025-09');
    await save();

    await screen.findByText(OWNER_MESSAGE);
    expect(saveSpy).toHaveBeenCalledTimes(2);
  });

  it('un empleo actual choca con el que se registra dentro de su periodo', async () => {
    const saveSpy = vi.spyOn(formApi, 'saveJob').mockResolvedValue({ message: 'Saved.' });
    const current = saved(1, '2024-06-01', null, 'Analista', 'Banco X');

    renderStep(draft(), [current]);
    await screen.findByText('Mejor oferta');
    setMonth('Desde', '2025-08');
    setMonth('Hasta', '2026-02');
    await save();

    await screen.findByText(
      'Se superpone con «Analista en Banco X» (jun 2024 a la fecha). Revise las fechas.',
    );
    expect(saveSpy).not.toHaveBeenCalled();
  });

  it('si el fin es anterior al inicio lo dice así, no como un traslape', async () => {
    const saveSpy = vi.spyOn(formApi, 'saveJob').mockResolvedValue({ message: 'Saved.' });

    renderStep(draft(), [first]);
    await screen.findByText('Mejor oferta');
    setMonth('Desde', '2025-08');
    setMonth('Hasta', '2025-02');
    await save();

    await screen.findByText('El mes en que salió no puede ser anterior al de inicio.');
    expect(screen.queryByText(/se superpone/i)).toBeNull();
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
    expect(screen.getByText('Revise las fechas: se superponen con otro empleo.')).toBeDefined();
    expect(screen.queryByText(/Revise su conexión/)).toBeNull();
    // El historial local estaba viejo: se relee para que la regla local nombre el empleo.
    expect(onSaved).toHaveBeenCalled();
    expect(onNext).not.toHaveBeenCalled();
  });

  it('si lo que choca es el fin, el mensaje va junto a "Hasta"', async () => {
    const saveSpy = vi.spyOn(formApi, 'saveJob').mockResolvedValue({ message: 'Saved.' });

    // Envuelve entero al primero: empieza antes y termina después.
    renderStep(draft(), [first]);
    await screen.findByText('Mejor oferta');
    setMonth('Desde', '2020-01');
    setMonth('Hasta', '2026-08');
    await save();

    const alert = await screen.findByText(OWNER_MESSAGE);
    expect(alert.closest('[data-error="true"]')?.textContent).toContain('Hasta');
    expect(saveSpy).not.toHaveBeenCalled();
  });
});

/** El id del mensaje de error que contiene `text`. */
function errorIdOf(text: string): string {
  return screen.getByText(text).id;
}
