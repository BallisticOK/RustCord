<div align="center">

# RustCord Bot

**The Discord bot for the [RustCord server](https://discord.gg/XWh8M3VHC2) — presence, roles, welcomes, moderation and help.**

[![License: GPL-3.0-or-later](https://img.shields.io/badge/license-GPL--3.0--or--later-3DA639?style=flat-square)](LICENSE)
[![Node + discord.js](https://img.shields.io/badge/Node-discord.js-5865F2?style=flat-square&logo=discord&logoColor=white)](https://discord.js.org)
[![Image](https://img.shields.io/badge/image-ghcr.io%2Fballisticok%2Frustcord--bot-2496ED?style=flat-square&logo=docker&logoColor=white)](https://ghcr.io/ballisticok/rustcord-bot)

[Commands](#commands) · [Layout](#layout) · [Running it](#running-it) · [The whole project](https://github.com/BallisticOK/RustCord/tree/main#the-rustcord-project)

</div>

---

## What it does

- **Presence:** shows as Online, with a status that changes every 45 seconds (watching rustcord.site,
  member count, RustCord installs, store size and more).
- **Auto role:** gives everyone the **Member** role when they join, creating the role if it's
  missing.
- **Welcomes** new members in #general, with buttons to opt in to update pings.
- **Logs** joins, leaves, bans and unbans in #mod-log, and flags accounts younger than 7 days.
- **Forum helper:** replies to new posts in #help, #bug-reports and #plugin-requests with a short
  checklist.
- **Reminders** that survive restarts.

### Commands

| Group | Commands |
|---|---|
| Info | `/help` `/download` `/faq` `/plugin` `/store` `/latest` `/stats` `/badges` `/serverinfo` `/userinfo` `/ping` `/about` |
| Community | `/pings` `/solved` `/remindme` |
| Staff | `/warn` `/warnings list\|clear` `/timeout` `/purge` `/slowmode` `/lock` `/say` |

Staff commands are hidden from members who lack the matching Discord permission. Release
announcements in #updates come from a GitHub webhook, not from this bot.

## Layout

```
src/
  index.js            entry point: loads everything, logs in
  config.js           server ids, colours, links (not secrets)
  commands/<group>/   one file per slash command: { data, execute, autocomplete?, cooldown? }
  components/         button and menu handlers, matched by customId "prefix:args"
  events/             one file per Discord event: { name, once?, execute }
  handlers/           loaders for commands, components and events
  services/           presence, members, reminders, warnings, rustcord.site API
  lib/                logger, JSON storage, embed and time helpers
  data/               FAQ text
scripts/check.js      CI check that every module loads and is well formed
```

To add a command, drop a file in `src/commands/<group>/` — it's picked up and registered on the
next start.

## Running it

It runs as the `bot` service in the RustCord Dockge stack, with its token in the stack's `.env` as
`BOT_TOKEN`. The image `ghcr.io/ballisticok/rustcord-bot` is built on every push to the `bot` branch.

In the [Developer Portal](https://discord.com/developers/applications), under **Bot**, turn on
**Server Members Intent** — without it the bot still runs its commands but can't give roles or
welcome people.

Locally:

```sh
npm install
DISCORD_TOKEN=... npm start     # run the bot
npm run check                   # validate every module without logging in
```

Data (warnings, reminders) is saved in `DATA_DIR` (default `./data`).

## License

GPL-3.0-or-later. See [LICENSE](LICENSE).
