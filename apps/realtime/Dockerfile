# Build from the repository root: docker build -f apps/realtime/Dockerfile .
FROM node:22-alpine AS build
RUN corepack enable
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/db/package.json packages/db/
COPY apps/realtime/package.json apps/realtime/
RUN pnpm install --frozen-lockfile --filter @pairprep/realtime...
COPY packages/shared packages/shared
COPY packages/db packages/db
COPY apps/realtime apps/realtime
RUN pnpm --filter @pairprep/realtime... build \
 && pnpm --filter @pairprep/realtime deploy --prod /out

FROM node:22-alpine
RUN apk add --no-cache openssl
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /out .
USER node
EXPOSE 1234
HEALTHCHECK --interval=15s --timeout=3s --start-period=10s CMD wget -qO- http://127.0.0.1:${REALTIME_PORT:-1234}/health || exit 1
CMD ["node", "dist/main.js"]
