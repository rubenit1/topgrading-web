/** Claves de React Query de la sesión. Aparte para que la sesión y los permisos las compartan. */
export const authKeys = {
  meAll: ['auth', 'me'] as const,
  /** Por cuenta: si otra persona entra en la misma pestaña, no ve los permisos de la anterior. */
  me: (userId: number | undefined) => ['auth', 'me', userId ?? 'sin-id'] as const,
};
