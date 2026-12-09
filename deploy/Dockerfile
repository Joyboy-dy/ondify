# syntax=docker/dockerfile:1.7
#
# Ondify production images. The build context is the repository root:
#   docker build -f deploy/Dockerfile --target api -t ondify-api .
#   docker build -f deploy/Dockerfile --target web -t ondify-web .
#   docker build -f deploy/Dockerfile --target worker -t ondify-worker .
# The context filter is deploy/Dockerfile.dockerignore (read next to this file).
# Apps are bundled into single files: the runtime stages carry no node_modules.

ARG BUN_VERSION=1

FROM oven/bun:${BUN_VERSION}-slim AS runtime

# ── Dependencies (cached while manifests and lockfile are unchanged) ─────────────────────
FROM oven/bun:${BUN_VERSION}-slim AS deps
WORKDIR /repo
COPY package.json bun.lock ./
COPY apps/web/package.json apps/web/
COPY apps/api/package.json apps/api/
COPY apps/worker/package.json apps/worker/
COPY packages/shared/package.json packages/shared/
COPY packages/db/package.json packages/db/
# The db package's postinstall runs `prisma generate`, which needs the schema.
COPY packages/db/prisma packages/db/prisma
COPY packages/db/prisma.config.ts packages/db/
RUN bun install --frozen-lockfile

# ── Build ─────────────────────────────────────────────────────────────────────────────────
FROM deps AS build
COPY . .
RUN bun run build

# ── Prisma CLI alone, to apply migrations at startup ─────────────────────────────────────
FROM oven/bun:${BUN_VERSION}-slim AS migrator
WORKDIR /app/db
RUN echo '{"name":"migrator","private":true,"dependencies":{"prisma":"7"}}' > package.json \
 && bun install --production \
 && rm -rf /root/.bun/install/cache
COPY packages/db/prisma.config.ts ./
COPY packages/db/prisma prisma

# ── API runtime ──────────────────────────────────────────────────────────────────────────
FROM runtime AS api
WORKDIR /app
ENV NODE_ENV=production API_PORT=3191
COPY --from=migrator --chown=bun:bun /app/db ./db
COPY --from=build --chown=bun:bun /repo/apps/api/dist ./dist
COPY --chmod=755 deploy/api-entrypoint.sh /usr/local/bin/api-entrypoint
USER bun
EXPOSE 3191
HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=3 \
  CMD ["bun", "-e", "const r = await fetch('http://127.0.0.1:' + (process.env.API_PORT ?? 3191) + '/api/health'); process.exit(r.ok ? 0 : 1)"]
ENTRYPOINT ["api-entrypoint"]

# ── Web runtime ──────────────────────────────────────────────────────────────────────────
FROM runtime AS web
WORKDIR /app
ENV NODE_ENV=production PORT=3000 API_INTERNAL_URL=http://api:3191
COPY --from=build --chown=bun:bun /repo/apps/web/dist ./dist
USER bun
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
  CMD ["bun", "-e", "const r = await fetch('http://127.0.0.1:' + (process.env.PORT ?? 3000) + '/'); process.exit(r.ok ? 0 : 1)"]
CMD ["bun", "dist/serve.js"]

# ── Worker runtime: Alpine, because its ffmpeg package is a fraction of Debian's ─────────
FROM oven/bun:${BUN_VERSION}-alpine AS worker
RUN apk add --no-cache ffmpeg
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build --chown=bun:bun /repo/apps/worker/dist ./dist
USER bun
CMD ["bun", "dist/index.js"]
