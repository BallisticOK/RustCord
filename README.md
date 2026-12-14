# RustCord Bot

The bot for the [RustCord Discord server](https://discord.gg/XWh8M3VHC2).

## What it does

- **Presence:** shows as Online, with a status that changes every 45 seconds (watching rustcord.site, member count, RustCord installs, store size, and more).
- **Auto role:** gives everyone the **Member** role when they join, and creates the role if it's missing.
- **Welcomes** new members in #general, with buttons to opt in to update pings.
- **Logs** joins, leaves, bans and unbans in #mod-log, and flags accounts younger than 7 days.
- **Forum helper:** replies to new posts in #help, #bug-reports and #plugin-requests with a short checklist.
- **Reminders** that survive restarts.

### Commands

| Group | Commands |
|---|---|
| Info | `/help` `/download` `/faq` `/plugin` `/store` `/latest` `/stats` `/badges` `/serverinfo` `/userinfo` `/ping` `/about` |
| Community | `/pings` `/solved` `/remindme` |
| Staff | `/warn` `/warnings list\|clear` `/timeout` `/purge` `/slowmode` `/lock` `/say` |

Staff commands are hidden from members who lack the matching Discord permission.

Release announcements in #updates come from a GitHub webhook, not from this bot.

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

To add a command, drop a file in `src/commands/<group>/`. It's picked up and registered on the next start.

## Running it

It runs as the `bot` service in the RustCord Dockge stack, with the token in the stack's `.env` as `BOT_TOKEN`.

In the [Developer Portal](https://discord.com/developers/applications), under **Bot**, turn on **Server Members Intent**. Without it the bot still runs its commands, but can't give roles or welcome people.

Locally: `npm install`, then `DISCORD_TOKEN=... npm start`. Data (warnings, reminders) is saved in `DATA_DIR` (default `./data`). `npm run check` validates everything without logging in.

## License

GPL-3.0-or-later
