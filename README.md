# RustCord Website

The RustCord website, written in Astro + Svelte 💜. It's a fork of [vencord.dev](https://github.com/Vencord/vencord.dev) by the Vencord contributors, under the AGPL-3.0.

The site is fully static. The plugin list and the plugin guide are fetched from the latest RustCord DevBuild and the `main` branch while it builds.

## Developing

```sh
corepack enable
pnpm install
pnpm dev
```

## Hosting with Dockge (or Docker Compose)

GitHub builds the image `ghcr.io/ballisticok/rustcord-website` on every push to the `website` branch, and again every night so the plugin list stays current.

1. In Dockge, create a new stack and paste in [`compose.yaml`](compose.yaml).
2. In the `.env` box, add `DOMAIN=your.domain` (see [`.env.example`](.env.example)).
3. Point your domain's DNS `A` (and `AAAA`, if you have IPv6) record at your server.
4. Open ports **80** and **443** (TCP), plus **443 UDP** for HTTP/3, and press Deploy.

Caddy fetches an HTTPS certificate for your domain by itself. To pick up a newer image, press **Update** in Dockge.

### Behind an existing reverse proxy

If something else (Nginx Proxy Manager, Traefik, another Caddy) already uses ports 80 and 443:

- set `DOMAIN=http://your.domain`,
- replace the three `ports` lines in `compose.yaml` with one like `"8080:80"`,
- point your proxy at `http://<server>:8080`.

## API routes

- GET `/faq.json`: the FAQ as a JSON array

## Credits

Original site by the Vencord contributors.
