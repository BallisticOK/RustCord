<div align="center">

# RustCord Website

**The home of RustCord — [rustcord.site](https://rustcord.site) — a fully static Astro + Svelte site. 💜**

[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-3DA639?style=flat-square)](LICENSE)
[![Astro + Svelte](https://img.shields.io/badge/Astro-%2B%20Svelte-FF5D01?style=flat-square&logo=astro&logoColor=white)](https://astro.build)
[![Image](https://img.shields.io/badge/image-ghcr.io%2Fballisticok%2Frustcord--website-2496ED?style=flat-square&logo=docker&logoColor=white)](https://ghcr.io/ballisticok/rustcord-website)

[rustcord.site](https://rustcord.site) · [Developing](#developing) · [Hosting](#hosting-with-dockge-or-docker-compose) · [The whole project](https://github.com/BallisticOK/RustCord/tree/main#the-rustcord-project)

</div>

---

A fork of [vencord.dev](https://github.com/Vencord/vencord.dev) by the Vencord contributors, under
the AGPL-3.0. The site is fully static; the plugin list and plugin guide are fetched from the latest
RustCord DevBuild and the `main` branch at build time, and rebuilt nightly so they stay current.

## Developing

```sh
corepack enable
pnpm install
pnpm dev          # local dev server
pnpm test         # checks
pnpm build        # production build
```

## Hosting with Dockge (or Docker Compose)

GitHub builds `ghcr.io/ballisticok/rustcord-website` on every push to the `website` branch, and again
every night so the plugin list stays fresh.

1. In Dockge, create a stack and paste in [`compose.yaml`](compose.yaml).
2. In the `.env` box, set `DOMAIN=your.domain` (see [`.env.example`](.env.example)).
3. Point your domain's DNS `A` (and `AAAA` for IPv6) record at your server.
4. Open ports **80** and **443** (TCP), plus **443 UDP** for HTTP/3, and press **Deploy**.

Caddy fetches the HTTPS certificate itself. To pick up a newer image, press **Update** in Dockge.

### Behind an existing reverse proxy

If something else (Nginx Proxy Manager, Traefik, another Caddy) already owns ports 80/443:

- set `DOMAIN=http://your.domain`,
- replace the three `ports` lines in `compose.yaml` with one like `"8080:80"`,
- point your proxy at `http://<server>:8080`.

## API routes

| Route | Returns |
|---|---|
| `GET /faq.json` | the FAQ as a JSON array |

## Credits & license

Original site by the Vencord contributors; licensed under the [GNU AGPL v3](LICENSE). Not affiliated
with or endorsed by the Vencord project.
