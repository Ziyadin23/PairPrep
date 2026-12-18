# Build from the repository root: docker build -f apps/api/Dockerfile .
FROM node:22-alpine AS build
RUN corepack enable
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/db/package.json packages/db/
COPY apps/api/package.json apps/api/
RUN pnpm install --frozen-lockfile --filter @pairprep/api...
COPY packages/shared packages/shared
COPY packages/db packages/db
COPY apps/api apps/api
RUN pnpm --filter @pairprep/api... build \
 && pnpm --filter @pairprep/api deploy --prod /out \
 && pnpm --filter @pairprep/db deploy --prod /migrate

FROM node:22-alpine
RUN apk add --no-cache openssl
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /out .
# Prisma schema, migrations and CLI, for: node migrate/node_modules/prisma/build/index.js migrate deploy
COPY --from=build --chown=node:node /migrate ./migrate
USER node
EXPOSE 4000
HEALTHCHECK --interval=15s --timeout=3s --start-period=15s CMD wget -qO- http://127.0.0.1:${API_PORT:-4000}/health || exit 1
CMD ["node", "dist/main.js"]
