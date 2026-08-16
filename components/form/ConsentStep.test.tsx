// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ConsentStep } from './ConsentStep';
import * as formApi from '@/lib/api/form';

describe('ConsentStep', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  function renderWithClient(ui: React.ReactElement) {
    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
      },
    });
    return render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>);
  }

  it('renders dual checkboxes un-checked by default when not previously accepted', async () => {
    vi.spyOn(formApi, 'getCurrentTerms').mockResolvedValue({
      id: 1,
      version: '1.0',
      title: 'Términos, condiciones y aviso de privacidad',
      body: 'Texto de prueba [PLAZO]',
      publishedAt: '2026-08-15T00:00:00Z',
    });

    renderWithClient(
      <ConsentStep
        applicationId={1}
        accepted={false}
        termsAccepted={false}
        onDone={() => {}}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Términos, condiciones y aviso de privacidad')).toBeDefined();
    });

    const checkboxes = screen.getAllByRole('checkbox') as HTMLInputElement[];
    expect(checkboxes).toHaveLength(2);
    expect(checkboxes[0].checked).toBe(false);
    expect(checkboxes[1].checked).toBe(false);

    const button = screen.getByRole('button', { name: 'Continuar' }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
  });

  it('enables the continue button only when both checkboxes are checked', async () => {
    vi.spyOn(formApi, 'getCurrentTerms').mockResolvedValue({
      id: 1,
      version: '1.0',
      title: 'Términos, condiciones y aviso de privacidad',
      body: 'Texto de prueba',
      publishedAt: '2026-08-15T00:00:00Z',
    });

    const acceptSpy = vi.spyOn(formApi, 'acceptConsent').mockResolvedValue({ message: 'OK' });
    const onDone = vi.fn();

    renderWithClient(
      <ConsentStep
        applicationId={42}
        accepted={false}
        termsAccepted={false}
        onDone={onDone}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Texto de prueba')).toBeDefined();
    });

    const [consentCheck, termsCheck] = screen.getAllByRole('checkbox') as HTMLInputElement[];
    const button = screen.getByRole('button', { name: 'Continuar' }) as HTMLButtonElement;

    // Check only consent
    fireEvent.click(consentCheck);
    expect(button.disabled).toBe(true);

    // Check terms
    fireEvent.click(termsCheck);
    expect(button.disabled).toBe(false);

    // Click continue
    fireEvent.click(button);

    await waitFor(() => {
      expect(acceptSpy).toHaveBeenCalledWith(42, { termsVersionId: 1 });
      expect(onDone).toHaveBeenCalled();
    });
  });
});
