# Builds the RustCord website as static files, then serves them with Caddy.
FROM node:24-alpine AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
# The build downloads the plugin list, so a cached copy of this step would be out of date
ARG BUILD_ID
RUN pnpm build

FROM caddy:2-alpine
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY deploy/entrypoint.sh /entrypoint.sh
COPY --from=build /app/dist /site-template
RUN chmod +x /entrypoint.sh
EXPOSE 80 443 443/udp
ENTRYPOINT ["/entrypoint.sh"]
