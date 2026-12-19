<div align="center">

# RustCord Cloud

**RustCord's sync backend — your plugins, settings, themes and more, shared across your devices.**

[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-3DA639?style=flat-square)](LICENSE)
[![Go](https://img.shields.io/badge/Go-Fiber%20%2B%20Redis-00ADD8?style=flat-square&logo=go&logoColor=white)](https://go.dev)
[![Image](https://img.shields.io/badge/image-ghcr.io%2Fballisticok%2Frustcord--cloud-2496ED?style=flat-square&logo=docker&logoColor=white)](https://ghcr.io/ballisticok/rustcord-cloud)
[![Forked from Vencloud](https://img.shields.io/badge/forked%20from-Vencloud-ED4245?style=flat-square)](https://github.com/Vencord/Vencloud)

[Self-hosting](#self-hosting) · [The whole project](https://github.com/BallisticOK/RustCord/tree/main#the-rustcord-project)

</div>

---

RustCord Cloud is the optional server behind RustCord's sync and community features. It's a small,
fast Go service (Fiber + Redis) that authenticates you with your Discord account and stores only
what you choose to sync. The official instance runs at **https://cloud.rustcord.site**; you can
also self-host your own.

## What it does

- **Settings sync** — keep your enabled plugins and their settings in step across devices.
- **Backups** — save and restore your whole configuration.
- **Draft sync** — unsent message drafts follow you between devices.
- **Badges** — the community badges that appear on profiles.
- **Opt-in stats** — anonymous usage totals, only if you turn them on.
- **Community plugins & themes** — submissions that the website and client show, signed by the
  server before they're offered.

Every field is documented in [`.env.example`](.env.example).

## Self-hosting

> [!WARNING]
> Your instance **must** be reachable over HTTPS — browsers block mixed content, so a plain-HTTP
> backend won't work with the web client.

A Docker image is published, so Docker is all you need.

### With Docker (recommended)

A stable image is built on [GHCR](https://ghcr.io/ballisticok/rustcord-cloud). Pull
`ghcr.io/ballisticok/rustcord-cloud` and use this repo's `docker-compose.yml` as your starting
point.

1. Copy `.env.example` to `.env` and fill it in (every variable is documented there).
2. Map the port — create a `docker-compose.override.yml` (this example uses `8485`):
   ```yaml
   services:
     backend:
       ports:
         - 8485:8080
   ```
3. Start it:
   ```sh
   docker compose up -d
   ```
   The server is then reachable on the port you mapped. Put it behind a reverse proxy that
   terminates HTTPS.

### From source

```sh
git clone -b cloud https://github.com/BallisticOK/RustCord RustCord-Cloud
cd RustCord-Cloud
cp .env.example .env            # then edit it
```

### Natively (advanced, unsupported)

Only the Docker setup is supported — the native path is for advanced users, and you'll also need to
run Redis yourself (see the Redis docs).

```sh
go build -o backend
export $(grep -v '^#' .env | xargs)   # load .env
./backend
```

## Building & checks

```sh
go build ./...
go test ./...
```

## Credits & license

A fork of [Vencloud](https://github.com/Vencord/Vencloud) by Vendicated and contributors, licensed
under the [GNU AGPL v3](LICENSE). **The AGPL matters here:** if you host a modified version for other
people, you must offer them its source code. Not affiliated with or endorsed by the Vencord project.
