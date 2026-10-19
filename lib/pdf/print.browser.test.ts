import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * El navegador se reutiliza entre descargas para no pagar su arranque en cada PDF (medido en el
 * plan B1: unos dos segundos). Lo que no puede reutilizarse es el contexto: ahí vive el token de
 * quien descarga.
 */

const launch = vi.fn();

vi.mock('playwright-core', () => ({ chromium: { launch: (...args: unknown[]) => launch(...args) } }));

function fakeBrowser({ fail = false } = {}) {
  const contexts: { close: ReturnType<typeof vi.fn> }[] = [];
  let connected = true;
  const listeners: Record<string, () => void> = {};

  const browser = {
    isConnected: () => connected,
    on: (event: string, listener: () => void) => {
      listeners[event] = listener;
    },
    close: vi.fn(async () => {}),
    newContext: vi.fn(async () => {
      const page = {
        addInitScript: vi.fn(async () => {}),
        goto: vi.fn(async () => {
          if (fail) throw new Error('se cayó');
        }),
        waitForSelector: vi.fn(async () => {}),
        $: vi.fn(async () => null),
        pdf: vi.fn(async () => Buffer.from('%PDF')),
        getAttribute: vi.fn(async () => 'Nombre'),
      };
      const context = { newPage: vi.fn(async () => page), close: vi.fn(async () => {}) };
      contexts.push(context);
      return context;
    }),
  };

  return {
    browser,
    contexts,
    disconnect() {
      connected = false;
      listeners.disconnected?.();
    },
  };
}

async function loadPrint() {
  vi.resetModules();
  return import('./print');
}

beforeEach(() => {
  launch.mockReset();
});

describe('navegador compartido', () => {
  it('dos descargas a la vez abren un solo navegador, cada una con su contexto', async () => {
    const fake = fakeBrowser();
    launch.mockResolvedValue(fake.browser);
    const { printSheet } = await loadPrint();

    const [a, b] = await Promise.all([
      printSheet('http://127.0.0.1:3000/hoja/1', 'token-a', false),
      printSheet('http://127.0.0.1:3000/hoja/2', 'token-b', false),
    ]);

    expect(a.ok && b.ok).toBe(true);
    expect(launch).toHaveBeenCalledTimes(1);
    expect(fake.browser.newContext).toHaveBeenCalledTimes(2);
  });

  it('la segunda descarga reutiliza el navegador de la primera', async () => {
    const fake = fakeBrowser();
    launch.mockResolvedValue(fake.browser);
    const { printSheet } = await loadPrint();

    await printSheet('http://127.0.0.1:3000/hoja/1', 't', false);
    await printSheet('http://127.0.0.1:3000/hoja/1', 't', false);

    expect(launch).toHaveBeenCalledTimes(1);
    expect(fake.browser.close).not.toHaveBeenCalled();
  });

  it('si el navegador se cayó, la próxima descarga abre otro', async () => {
    const first = fakeBrowser();
    const second = fakeBrowser();
    launch.mockResolvedValueOnce(first.browser).mockResolvedValueOnce(second.browser);
    const { printSheet } = await loadPrint();

    await printSheet('http://127.0.0.1:3000/hoja/1', 't', false);
    first.disconnect();
    const result = await printSheet('http://127.0.0.1:3000/hoja/1', 't', false);

    expect(result.ok).toBe(true);
    expect(launch).toHaveBeenCalledTimes(2);
  });

  it('si abrir el navegador falla, la próxima descarga lo vuelve a intentar', async () => {
    const fake = fakeBrowser();
    launch.mockRejectedValueOnce(new Error('sin chromium')).mockResolvedValueOnce(fake.browser);
    const { printSheet } = await loadPrint();

    const failed = await printSheet('http://127.0.0.1:3000/hoja/1', 't', false);
    const retried = await printSheet('http://127.0.0.1:3000/hoja/1', 't', false);

    expect(failed.ok).toBe(false);
    expect(retried.ok).toBe(true);
  });

  it('el contexto, con el token adentro, se cierra siempre, también si la hoja falla', async () => {
    const ok = fakeBrowser();
    launch.mockResolvedValue(ok.browser);
    let print = (await loadPrint()).printSheet;
    await print('http://127.0.0.1:3000/hoja/1', 't', false);
    expect(ok.contexts[0].close).toHaveBeenCalled();

    const broken = fakeBrowser({ fail: true });
    launch.mockReset();
    launch.mockResolvedValue(broken.browser);
    print = (await loadPrint()).printSheet;
    const result = await print('http://127.0.0.1:3000/hoja/1', 't', false);
    expect(result.ok).toBe(false);
    expect(broken.contexts[0].close).toHaveBeenCalled();
  });

  it('informa cuánto tardó cada etapa', async () => {
    launch.mockResolvedValue(fakeBrowser().browser);
    const { printSheet } = await loadPrint();

    const result = await printSheet('http://127.0.0.1:3000/hoja/1', 't', false);

    expect(result.timing).toMatch(/^navegador;dur=\d+, carga;dur=\d+, hoja;dur=\d+, pdf;dur=\d+$/);
  });
});
