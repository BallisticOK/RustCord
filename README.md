# RustCord Bot

The bot for the [RustCord Discord server](https://discord.gg/XWh8M3VHC2).

- Gives everyone the **Member** role when they join (and creates the role if it's missing)
- Welcomes new members in #general, logs joins, leaves and bans in #mod-log, and flags accounts younger than 7 days
- Replies to new posts in #help, #bug-reports and #plugin-requests with a short checklist
- Slash commands:
  - Everyone: `/help`, `/download`, `/faq`, `/plugin`, `/latest`, `/stats`, `/badges`, `/pings`, `/solved`
  - Staff: `/warn`, `/warnings`, `/clearwarnings`, `/purge`, `/slowmode`

Release announcements in #updates don't come from this bot; GitHub posts them through a webhook.

## Running it

It runs as the `bot` service in the RustCord Dockge stack. Put the token in the stack's `.env`:

```
DISCORD_TOKEN=...
```

In the [Developer Portal](https://discord.com/developers/applications), under **Bot**, turn on **Server Members Intent**. Without it the bot still runs its commands, but can't give roles or welcome people.

Locally: `npm install`, then `DISCORD_TOKEN=... npm start`. Warnings are saved in `DATA_DIR` (default `./data`).

Server ids live in [src/config.js](src/config.js).

## License

GPL-3.0-or-later
