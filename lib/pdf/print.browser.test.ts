import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * El navegador se reutiliza entre descargas para no pagar su arranque en cada PDF (medido en el
 * plan B1: unos dos segundos). Lo que no puede reutilizarse es el contexto: ahí vive el token de
 * quien descarga.
 */

const launch = vi.fn();

vi.mock('playwright-core', () => ({ chromium: { launch: (...args: unknown[]) => launch(...args) } }));

type FakePage = {
  calls: string[];
  addInitScript: ReturnType<typeof vi.fn>;
  goto: ReturnType<typeof vi.fn>;
};

function fakeBrowser({ fail = false } = {}) {
  const contexts: { close: ReturnType<typeof vi.fn>; page: FakePage }[] = [];
  let connected = true;

  const browser = {
    isConnected: () => connected,
    close: vi.fn(async () => {
      connected = false;
    }),
    newContext: vi.fn(async () => {
      // `calls` registra el orden: la espera de imágenes tiene que ir antes de imprimir.
      const calls: string[] = [];
      const page = {
        calls,
        addInitScript: vi.fn(async () => {}),
        goto: vi.fn(async () => {
          calls.push('goto');
          if (fail) throw new Error('se cayó');
        }),
        waitForSelector: vi.fn(async () => {
          calls.push('ready');
        }),
        $: vi.fn(async () => null),
        evaluate: vi.fn(async () => {
          calls.push('assets');
        }),
        pdf: vi.fn(async () => {
          calls.push('pdf');
          return Buffer.from('%PDF');
        }),
        getAttribute: vi.fn(async () => 'Nombre'),
      };
      const context = { page, newPage: vi.fn(async () => page), close: vi.fn(async () => {}) };
      contexts.push(context);
      return context;
    }),
  };

  return {
    browser,
    contexts,
    disconnect() {
      connected = false;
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

afterEach(() => {
  vi.useRealTimers();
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
    // Cada contexto recibe sólo el token de su descarga.
    const tokens = fake.contexts.map((context) => context.page.addInitScript.mock.calls[0][1][0]);
    expect(tokens.sort()).toEqual(['token-a', 'token-b']);
  });

  it('si el arranque falla con varias descargas esperando, no queda ningún Chromium huérfano', async () => {
    const replacement = fakeBrowser();
    launch
      .mockRejectedValueOnce(new Error('sin chromium'))
      .mockResolvedValue(replacement.browser);
    const { printSheet } = await loadPrint();

    // La primera abre y falla; las otras tres esperaban ese mismo arranque.
    const first = printSheet('http://127.0.0.1:3000/hoja/1', 't', false);
    const waiting = [1, 2, 3].map(() => printSheet('http://127.0.0.1:3000/hoja/1', 't', false));
    const results = await Promise.all([first, ...waiting]);

    expect(results[0].ok).toBe(false);
    expect(results.slice(1).every((result) => result.ok)).toBe(true);
    // Un arranque fallido y uno solo de reemplazo, compartido por las tres.
    expect(launch).toHaveBeenCalledTimes(2);
  });

  it('carga con domcontentloaded y espera imágenes y fuente antes de imprimir', async () => {
    const fake = fakeBrowser();
    launch.mockResolvedValue(fake.browser);
    const { printSheet } = await loadPrint();

    await printSheet('http://127.0.0.1:3000/hoja/1', 't', false);

    const page = fake.contexts[0].page;
    expect(page.goto.mock.calls[0][1]).toMatchObject({ waitUntil: 'domcontentloaded' });
    expect(page.calls).toEqual(['goto', 'ready', 'assets', 'pdf']);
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

    expect(result.timing).toMatch(
      /^navegador;dur=\d+, carga;dur=\d+, hoja;dur=\d+, imagenes;dur=\d+, pdf;dur=\d+$/,
    );
  });
});

describe('cierre por inactividad', () => {
  it('a los 30 minutos sin descargas cierra el navegador, y la siguiente abre otro', async () => {
    vi.useFakeTimers();
    const first = fakeBrowser();
    const second = fakeBrowser();
    launch.mockResolvedValueOnce(first.browser).mockResolvedValueOnce(second.browser);
    const { printSheet } = await loadPrint();

    await printSheet('http://127.0.0.1:3000/hoja/1', 't', false);
    await vi.advanceTimersByTimeAsync(30 * 60_000);

    expect(first.browser.close).toHaveBeenCalledTimes(1);
    await printSheet('http://127.0.0.1:3000/hoja/1', 't', false);
    expect(launch).toHaveBeenCalledTimes(2);
  });

  it('una descarga antes del plazo reinicia la cuenta', async () => {
    vi.useFakeTimers();
    const fake = fakeBrowser();
    launch.mockResolvedValue(fake.browser);
    const { printSheet } = await loadPrint();

    await printSheet('http://127.0.0.1:3000/hoja/1', 't', false);
    await vi.advanceTimersByTimeAsync(29 * 60_000);
    await printSheet('http://127.0.0.1:3000/hoja/1', 't', false);
    await vi.advanceTimersByTimeAsync(29 * 60_000);

    expect(fake.browser.close).not.toHaveBeenCalled();
    expect(launch).toHaveBeenCalledTimes(1);
  });
});
