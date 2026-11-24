# NEBRIQO web app. Build from the repository root:
#   docker build -f apps/web/Dockerfile -t nebriqo-web .
FROM node:22-slim AS build
RUN corepack enable
WORKDIR /repo
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/web apps/web
ENV NEXT_TELEMETRY_DISABLED=1
RUN pnpm install --frozen-lockfile --filter @nebriqo/web... && pnpm --filter @nebriqo/shared build && pnpm --filter @nebriqo/web build

FROM node:22-slim
RUN corepack enable && useradd -r -u 1001 nebriqo
WORKDIR /repo
COPY --from=build /repo /repo
USER nebriqo
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
EXPOSE 3000
# API_URL is read at run time, so one image serves every environment.
CMD ["pnpm", "--filter", "@nebriqo/web", "start"]
