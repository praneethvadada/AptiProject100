# NEBRIQO web app (Next.js), built from the nebriqo 2 repository's web app. Build context: this folder.
FROM node:22-slim AS build
RUN corepack enable
WORKDIR /repo
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/web apps/web
ENV NEXT_TELEMETRY_DISABLED=1
# Release 1 has no public sign-up. Set to true to show "On my own" again.
ARG NEXT_PUBLIC_FEATURE_SELF_SIGNUP=false
ENV NEXT_PUBLIC_FEATURE_SELF_SIGNUP=$NEXT_PUBLIC_FEATURE_SELF_SIGNUP
RUN pnpm install --no-frozen-lockfile --filter @nebriqo/web... && pnpm --filter @nebriqo/shared build && pnpm --filter @nebriqo/web build

FROM node:22-slim
RUN useradd -r -u 1001 nebriqo
WORKDIR /repo/apps/web
COPY --from=build /repo /repo
# Next.js writes resized images here while running; without this every image request logs a permission error.
RUN mkdir -p .next/cache && chown -R nebriqo .next/cache
USER nebriqo
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
# Records each connection's real address for request limits (see apps/web/socket-address.js).
ENV NODE_OPTIONS="--require /repo/apps/web/socket-address.js"
EXPOSE 3000
# API_URL is read at run time: it points at our API gateway, which serves /v1 for this app.
CMD ["./node_modules/.bin/next", "start", "-p", "3000"]
