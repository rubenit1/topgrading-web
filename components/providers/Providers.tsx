'use client';

import { useState, type ReactNode } from 'react';
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError } from '@/lib/api/client';
import { authKeys } from '@/lib/auth/keys';
import { SessionProvider } from '@/lib/auth/session';

/** Aparte del componente para que las pruebas usen exactamente el mismo cliente. */
export function createQueryClient(): QueryClient {
  /**
   * Un 403 casi siempre quiere decir que la Admin le quitó un permiso después de que se cargó la
   * pantalla. Se vuelve a preguntar qué puede hacer, así el control que lo provocó desaparece en
   * vez de seguir ofreciendo algo que la API rechaza. Nunca por un 403 de `/auth/me` mismo: eso
   * sería pedirlo otra vez para siempre.
   */
  const refreshPermissionsOn403 = (error: unknown, queryKey?: readonly unknown[]) => {
    if (!(error instanceof ApiError) || error.status !== 403) return;
    if (queryKey?.[0] === authKeys.meAll[0]) return;
    void client.invalidateQueries({ queryKey: authKeys.meAll });
  };

  const client: QueryClient = new QueryClient({
    queryCache: new QueryCache({
      onError: (error, query) => refreshPermissionsOn403(error, query.queryKey),
    }),
    mutationCache: new MutationCache({
      onError: (error) => refreshPermissionsOn403(error),
    }),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: (failureCount, error) => {
          // Retrying a 4xx just repeats a refused request. The 401 case is already handled
          // one layer down, where the token is renewed and the call replayed once.
          if (error instanceof ApiError && error.status < 500) return false;
          return failureCount < 2;
        },
      },
    },
  });

  return client;
}

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(createQueryClient);

  return (
    <QueryClientProvider client={queryClient}>
      <SessionProvider>{children}</SessionProvider>
    </QueryClientProvider>
  );
}
