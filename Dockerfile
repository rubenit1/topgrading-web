# ── Contenedor para Azure ──────────────────────────────────────────────────────
#
# La imagen base es la de Playwright de Microsoft porque el PDF del Snapshot se imprime con
# Chromium dentro de este mismo servicio. En Azure eso obliga a contenedor: App Service (código)
# no trae las bibliotecas nativas que Chromium necesita —libnspr4, libnss3 y compañía— y la
# recomendación de Microsoft para dependencias nativas es justamente contenedor.
#
# La versión de la imagen debe coincidir con la de playwright-core en package.json.

FROM mcr.microsoft.com/playwright:v1.62.1-noble AS base

# ── dependencias ──────────────────────────────────────────────────────────────
FROM base AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# ── compilación ───────────────────────────────────────────────────────────────
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

# ── ejecución ─────────────────────────────────────────────────────────────────
FROM base AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
# La imagen de Playwright instala los navegadores aquí; el impresor lo lee de esta variable.
ENV CHROMIUM_PATH=/ms-playwright/chromium-1223/chrome-linux/chrome

# Sin privilegios: el contenedor corre un navegador, que es la pieza que conviene contener.
RUN groupadd --system --gid 1001 nodejs && useradd --system --uid 1001 --gid nodejs nextjs

COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs
EXPOSE 3000
ENV PORT=3000 HOSTNAME=0.0.0.0

# API_ORIGIN es obligatorio: instrumentation.ts no deja arrancar sin él.
CMD ["node", "server.js"]
