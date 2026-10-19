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
# El commit que se está construyendo; /version lo devuelve para que el despliegue confirme que
# responde la imagen nueva.
ARG GIT_SHA=desconocido
ENV GIT_SHA=$GIT_SHA
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

# Ninguna URL vive en la imagen: API_ORIGIN se inyecta al desplegar y se lee en cada petición.

# La ruta del navegador NO se fija: la imagen la cambia con cada versión (v1.62.1 trae
# chromium-1234, no la que traía la anterior) y una ruta fija revienta en tiempo de ejecución,
# después de desplegar. playwright-core encuentra el suyo mientras su versión coincida con la de
# la imagen — por eso ambas se mueven juntas.

# Sin privilegios: el contenedor corre un navegador, que es la pieza que más conviene contener.
# `pwuser` ya viene en la imagen de Playwright con uid 1001; crear otro con el mismo id falla.
COPY --from=builder /app/public ./public
COPY --from=builder --chown=pwuser:pwuser /app/.next/standalone ./
COPY --from=builder --chown=pwuser:pwuser /app/.next/static ./.next/static

USER pwuser
EXPOSE 3000
ENV PORT=3000 HOSTNAME=0.0.0.0

# API_ORIGIN es obligatorio: instrumentation.ts no deja arrancar sin él.
CMD ["node", "server.js"]
