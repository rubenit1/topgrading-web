// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { QuestionList } from './QuestionList';
import * as catalogApi from '../../lib/api/catalog';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function renderList() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <QuestionList competencyId={1} />
    </QueryClientProvider>,
  );
}

const question = {
  id: 7,
  competencyId: 1,
  questionText: '¿Qué aprendió más rápido que sus colegas?',
  sortOrder: 1,
  active: true,
};

describe('QuestionList', () => {
  it('guarda al salir del campo, sin botón Guardar, y confirma "Guardado"', async () => {
    vi.spyOn(catalogApi, 'getQuestions').mockResolvedValue([question]);
    const update = vi.spyOn(catalogApi, 'updateQuestion').mockResolvedValue({ message: 'ok' });
    renderList();

    const input = await screen.findByDisplayValue(question.questionText);
    fireEvent.change(input, { target: { value: '  ¿Qué aprendió solo?  ' } });

    expect(screen.queryByRole('button', { name: /Guardar/ })).toBeNull();

    fireEvent.blur(input);

    expect(await screen.findByText('Guardado')).toBeDefined();
    expect(update).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith(7, '¿Qué aprendió solo?');
  });

  it('Enter también guarda', async () => {
    vi.spyOn(catalogApi, 'getQuestions').mockResolvedValue([question]);
    const update = vi.spyOn(catalogApi, 'updateQuestion').mockResolvedValue({ message: 'ok' });
    renderList();

    const input = await screen.findByDisplayValue(question.questionText);
    input.focus();
    fireEvent.change(input, { target: { value: 'Otra' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(await screen.findByText('Guardado')).toBeDefined();
    expect(update).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith(7, 'Otra');
  });

  it('vaciar el campo no guarda nada y devuelve el texto guardado', async () => {
    vi.spyOn(catalogApi, 'getQuestions').mockResolvedValue([question]);
    const update = vi.spyOn(catalogApi, 'updateQuestion').mockResolvedValue({ message: 'ok' });
    renderList();

    const input = (await screen.findByDisplayValue(question.questionText)) as HTMLInputElement;
    fireEvent.change(input, { target: { value: '   ' } });
    fireEvent.blur(input);
    // La mutación arranca en una vuelta posterior: sin esperar, "no se llamó" sería un falso verde.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });

    expect(update).not.toHaveBeenCalled();
    expect(input.value).toBe(question.questionText);
  });

  it('si falla, lo dice en el mismo lugar', async () => {
    vi.spyOn(catalogApi, 'getQuestions').mockResolvedValue([question]);
    vi.spyOn(catalogApi, 'updateQuestion').mockRejectedValue(new Error('red'));
    renderList();

    const input = await screen.findByDisplayValue(question.questionText);
    fireEvent.change(input, { target: { value: 'Otra' } });
    fireEvent.blur(input);

    expect(await screen.findByText(/No se guardó/)).toBeDefined();
  });

  it('el ejemplo de pregunta nueva es una oración completa', async () => {
    vi.spyOn(catalogApi, 'getQuestions').mockResolvedValue([]);
    renderList();

    const input = screen.getByRole('textbox', { name: 'Nueva pregunta' }) as HTMLInputElement;
    expect(input.placeholder).not.toMatch(/…$/);
    expect(input.placeholder).toMatch(/\.$/);
    expect(input.placeholder).toContain('en la que');
    expect(input.placeholder.length).toBeLessThanOrEqual(75);
  });
});

describe('QuestionList: un envío por texto', () => {
  it('no reenvía el mismo texto mientras el guardado va en camino', async () => {
    vi.spyOn(catalogApi, 'getQuestions').mockResolvedValue([question]);
    let resolve: (value: { message: string }) => void = () => {};
    const update = vi
      .spyOn(catalogApi, 'updateQuestion')
      .mockImplementation(() => new Promise((r) => (resolve = r)));
    renderList();

    const input = await screen.findByDisplayValue(question.questionText);
    fireEvent.change(input, { target: { value: 'Otra' } });
    fireEvent.blur(input);
    await screen.findByText('Guardando…');
    fireEvent.blur(input);
    fireEvent.blur(input);

    await act(async () => resolve({ message: 'ok' }));
    expect(update).toHaveBeenCalledTimes(1);
  });

  it('no dice "Guardado" si se siguió escribiendo mientras se guardaba', async () => {
    vi.spyOn(catalogApi, 'getQuestions').mockResolvedValue([question]);
    let resolve: (value: { message: string }) => void = () => {};
    vi.spyOn(catalogApi, 'updateQuestion').mockImplementation(() => new Promise((r) => (resolve = r)));
    renderList();

    const input = await screen.findByDisplayValue(question.questionText);
    fireEvent.change(input, { target: { value: 'Otra' } });
    fireEvent.blur(input);
    await screen.findByText('Guardando…');
    fireEvent.change(input, { target: { value: 'Otra cosa' } });

    await act(async () => resolve({ message: 'ok' }));
    expect(screen.queryByText('Guardado')).toBeNull();
  });
});

describe('QuestionList: envíos en fila', () => {
  it('si se escribe C mientras B va en camino, C espera y "Guardado" sólo con lo último persistido', async () => {
    vi.spyOn(catalogApi, 'getQuestions').mockResolvedValue([question]);
    const pending: Array<(value: { message: string }) => void> = [];
    const update = vi
      .spyOn(catalogApi, 'updateQuestion')
      .mockImplementation(() => new Promise((r) => pending.push(r)));
    renderList();

    const input = await screen.findByDisplayValue(question.questionText);
    fireEvent.change(input, { target: { value: 'B' } });
    fireEvent.blur(input);
    fireEvent.change(input, { target: { value: 'C' } });
    fireEvent.blur(input);

    // Nunca dos a la vez.
    expect(update).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenLastCalledWith(7, 'B');

    await act(async () => pending[0]({ message: 'ok' }));
    expect(update).toHaveBeenCalledTimes(2);
    expect(update).toHaveBeenLastCalledWith(7, 'C');
    expect(screen.queryByText('Guardado')).toBeNull();

    await act(async () => pending[1]({ message: 'ok' }));
    expect(await screen.findByText('Guardado')).toBeDefined();
  });

  it('si vuelve al texto que va en camino, no encola nada', async () => {
    vi.spyOn(catalogApi, 'getQuestions').mockResolvedValue([question]);
    const pending: Array<(value: { message: string }) => void> = [];
    const update = vi
      .spyOn(catalogApi, 'updateQuestion')
      .mockImplementation(() => new Promise((r) => pending.push(r)));
    renderList();

    const input = await screen.findByDisplayValue(question.questionText);
    fireEvent.change(input, { target: { value: 'B' } });
    fireEvent.blur(input);
    fireEvent.change(input, { target: { value: 'C' } });
    fireEvent.blur(input);
    fireEvent.change(input, { target: { value: 'B' } });
    fireEvent.blur(input);

    await act(async () => pending[0]({ message: 'ok' }));
    expect(update).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Guardado')).toBeDefined();
  });
});

describe('QuestionList: la cola no sobrevive a vaciar ni a dar de baja', () => {
  it('vaciar con un envío en fila vuelve a lo que va en camino y no manda lo encolado', async () => {
    vi.spyOn(catalogApi, 'getQuestions').mockResolvedValue([question]);
    const pending: Array<(value: { message: string }) => void> = [];
    const update = vi
      .spyOn(catalogApi, 'updateQuestion')
      .mockImplementation(() => new Promise((r) => pending.push(r)));
    renderList();

    const input = (await screen.findByDisplayValue(question.questionText)) as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'B' } });
    fireEvent.blur(input);
    fireEvent.change(input, { target: { value: 'C' } });
    fireEvent.blur(input);
    fireEvent.change(input, { target: { value: '  ' } });
    fireEvent.blur(input);
    expect(input.value).toBe('B');

    await act(async () => pending[0]({ message: 'ok' }));
    expect(update).toHaveBeenCalledTimes(1);
    expect(input.value).toBe('B');
  });

  it('dar de baja cancela lo encolado e ignora la respuesta tardía', async () => {
    vi.spyOn(catalogApi, 'getQuestions').mockResolvedValue([question]);
    vi.spyOn(catalogApi, 'deactivateQuestion').mockResolvedValue({ message: 'ok' });
    let reject: (error: Error) => void = () => {};
    const update = vi
      .spyOn(catalogApi, 'updateQuestion')
      .mockImplementation(() => new Promise((_r, j) => (reject = j)));
    const onSaveFailed = vi.fn();
    const onSaved = vi.fn();
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <QuestionList competencyId={1} onSaveFailed={onSaveFailed} onSaved={onSaved} />
      </QueryClientProvider>,
    );

    const input = await screen.findByDisplayValue(question.questionText);
    fireEvent.change(input, { target: { value: 'B' } });
    fireEvent.blur(input);
    fireEvent.change(input, { target: { value: 'C' } });
    fireEvent.blur(input);

    fireEvent.click(screen.getByRole('button', { name: 'Dar de baja esta pregunta' }));
    fireEvent.click(screen.getByRole('button', { name: 'Dar de baja' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(7));

    await act(async () => reject(new Error('red')));
    expect(update).toHaveBeenCalledTimes(1);
    expect(onSaveFailed).not.toHaveBeenCalled();
    expect(screen.queryByText(/No se guardó/)).toBeNull();
  });
});

describe('QuestionList: una baja que falla no deja la pregunta trabada', () => {
  it('con un PUT en camino y la baja rechazada, el cambio siguiente sí sale', async () => {
    vi.spyOn(catalogApi, 'getQuestions').mockResolvedValue([question]);
    vi.spyOn(catalogApi, 'deactivateQuestion').mockRejectedValue(new Error('red'));
    const pending: Array<(value: { message: string }) => void> = [];
    const update = vi
      .spyOn(catalogApi, 'updateQuestion')
      .mockImplementation(() => new Promise((r) => pending.push(r)));
    renderList();

    const input = await screen.findByDisplayValue(question.questionText);
    fireEvent.change(input, { target: { value: 'B' } });
    // El clic en la X dispara el blur: el PUT sale antes de la baja.
    fireEvent.blur(input);
    fireEvent.click(screen.getByRole('button', { name: 'Dar de baja esta pregunta' }));
    fireEvent.click(screen.getByRole('button', { name: 'Dar de baja' }));
    await act(async () => pending[0]({ message: 'ok' }));
    expect(await screen.findByText('No se pudo dar de baja la pregunta.')).toBeDefined();

    fireEvent.change(input, { target: { value: 'C' } });
    fireEvent.blur(input);
    // Según el orden de las respuestas, B puede reenviarse antes (su respuesta se ignoró durante
    // la baja). Se contestan los envíos de a uno hasta que salga C; si la cola se trabó, no sale.
    for (let answered = 1; answered <= 3 && update.mock.lastCall?.[1] !== 'C'; answered++) {
      if (pending.length > answered) {
        await act(async () => pending[answered]({ message: 'ok' }));
      }
    }
    expect(update).toHaveBeenLastCalledWith(7, 'C');
    await act(async () => pending[pending.length - 1]({ message: 'ok' }));
    expect(await screen.findByText('Guardado')).toBeDefined();
    expect(screen.queryByText('Guardando…')).toBeNull();
  });
});

describe('QuestionList: últimos bordes de la cola', () => {
  it('tras una baja fallida, lo que iba en camino se reenvía solo y termina en "Guardado"', async () => {
    vi.spyOn(catalogApi, 'getQuestions').mockResolvedValue([question]);
    let rejectRemoval: (error: Error) => void = () => {};
    vi.spyOn(catalogApi, 'deactivateQuestion').mockImplementation(
      () => new Promise((_r, j) => (rejectRemoval = j)),
    );
    const pending: Array<(value: { message: string }) => void> = [];
    const update = vi
      .spyOn(catalogApi, 'updateQuestion')
      .mockImplementation(() => new Promise((r) => pending.push(r)));
    renderList();

    const input = await screen.findByDisplayValue(question.questionText);
    fireEvent.change(input, { target: { value: 'B' } });
    fireEvent.blur(input);
    fireEvent.click(screen.getByRole('button', { name: 'Dar de baja esta pregunta' }));
    fireEvent.click(screen.getByRole('button', { name: 'Dar de baja' }));
    await waitFor(() => expect(catalogApi.deactivateQuestion).toHaveBeenCalled());

    // La respuesta de B llega con la baja en curso y se ignora; después la baja falla.
    await act(async () => pending[0]({ message: 'ok' }));
    await act(async () => rejectRemoval(new Error('red')));

    expect(update).toHaveBeenCalledTimes(2);
    expect(update).toHaveBeenLastCalledWith(7, 'B');
    await act(async () => pending[1]({ message: 'ok' }));
    expect(await screen.findByText('Guardado')).toBeDefined();
  });

  it('si volvió al texto guardado y lo que iba en camino falla, no avisa nada', async () => {
    vi.spyOn(catalogApi, 'getQuestions').mockResolvedValue([question]);
    let reject: (error: Error) => void = () => {};
    vi.spyOn(catalogApi, 'updateQuestion').mockImplementation(() => new Promise((_r, j) => (reject = j)));
    const onSaveFailed = vi.fn();
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <QuestionList competencyId={1} onSaveFailed={onSaveFailed} />
      </QueryClientProvider>,
    );

    const input = await screen.findByDisplayValue(question.questionText);
    fireEvent.change(input, { target: { value: 'B' } });
    fireEvent.blur(input);
    fireEvent.change(input, { target: { value: question.questionText } });
    fireEvent.blur(input);

    await act(async () => reject(new Error('red')));
    expect(onSaveFailed).not.toHaveBeenCalled();
    expect(screen.queryByText(/No se guardó/)).toBeNull();
  });
});
