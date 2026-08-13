// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { UseQueryResult } from '@tanstack/react-query';

afterEach(() => {
  cleanup();
});
import { Field, QueryState, ScaleInput, TextInput } from './Ui';

describe('Field component (P1 accessibility pattern)', () => {
  it('assigns exact label as input accessible name without appending hint or error text', () => {
    render(
      <Field label="DPI" hint="13 dígitos en Guatemala" error="DPI es requerido">
        {(props) => <TextInput {...props} />}
      </Field>,
    );

    // Exact name match: 'DPI'
    const input = screen.getByRole('textbox', { name: 'DPI' });
    expect(input).toBeDefined();

    // Must NOT match label containing hint text
    expect(() => screen.getByRole('textbox', { name: /13 dígitos/ })).toThrow();

    // Check aria-describedby links to hint and error
    const describedBy = input.getAttribute('aria-describedby');
    expect(describedBy).toBeTruthy();

    const hintEl = screen.getByText('13 dígitos en Guatemala');
    const errorEl = screen.getByText('DPI es requerido');

    expect(describedBy).toContain(hintEl.id);
    expect(describedBy).toContain(errorEl.id);
    expect(input.getAttribute('aria-invalid')).toBe('true');
  });
});

describe('ScaleInput component (P7 roving tabindex pattern)', () => {
  const options = [
    { value: 1, label: '1' },
    { value: 2, label: '2' },
    { value: 3, label: '3' },
    { value: 4, label: '4' },
    { value: 5, label: '5' },
  ];

  it('renders 29 competencies with roving tabindex (exactly 29 focusable elements, not 145)', () => {
    const handleChanges = Array.from({ length: 29 }, () => vi.fn());
    render(
      <div>
        {Array.from({ length: 29 }).map((_, i) => (
          <ScaleInput
            key={i}
            label={`Competencia ${i + 1}`}
            options={options}
            value={1}
            onChange={handleChanges[i]}
          />
        ))}
      </div>,
    );

    // Query all elements with role radio
    const radios = screen.getAllByRole('radio');
    expect(radios.length).toBe(29 * 5); // 145 total radio buttons

    // Verify NONE use role="button" or aria-pressed
    expect(screen.queryAllByRole('button')).toHaveLength(0);

    // Count focusable elements (tabIndex !== -1)
    const focusable = radios.filter((el) => el.getAttribute('tabindex') !== '-1');
    expect(focusable.length).toBe(29); // Exactly 29 tab stops across 29 competencies!
  });

  it('navigates options via ArrowRight keyboard event and triggers onChange', () => {
    const handleChange = vi.fn();
    render(
      <ScaleInput
        label="Liderazgo"
        options={options}
        value={1}
        onChange={handleChange}
      />,
    );

    const activeRadio = screen.getByRole('radio', { name: '1' });
    fireEvent.keyDown(activeRadio, { key: 'ArrowRight' });

    expect(handleChange).toHaveBeenCalledWith(2);
  });
});

describe('QueryState component', () => {
  it('renders ErrorNote and retry button on query error, executing refetch on click', () => {
    const mockRefetch = vi.fn();
    // `QueryState` sólo lee estas cuatro propiedades. Se afirma contra la forma que consume, no
    // contra `UseQueryResult` entero: un `as any` apagaría también los errores de verdad, y es lo
    // que rompía el build — `next build` trata `no-explicit-any` como error, no como aviso.
    const mockQuery = {
      isPending: false,
      isError: true,
      error: new Error('Network error'),
      data: undefined,
      refetch: mockRefetch,
    } as unknown as UseQueryResult<string>;

    render(
      <QueryState query={mockQuery} errorText="No se pudieron cargar los datos">
        {(data) => <div>{String(data)}</div>}
      </QueryState>,
    );

    // Assert error message appears in role="alert"
    const alert = screen.getByRole('alert');
    expect(alert.textContent).toContain('No se pudieron cargar los datos');

    // Assert retry button is rendered
    const retryBtn = screen.getByRole('button', { name: 'Reintentar' });
    expect(retryBtn).toBeDefined();

    // Click retry button and assert refetch call
    fireEvent.click(retryBtn);
    expect(mockRefetch).toHaveBeenCalledTimes(1);
  });
});
