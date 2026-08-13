// @vitest-environment jsdom
import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Field, TextInput } from './Ui';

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
