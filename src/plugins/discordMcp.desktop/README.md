# DiscordMCP

Lets AI apps that speak the [Model Context Protocol](https://modelcontextprotocol.io) (Claude Code, Claude Desktop, Codex, Cursor and others) use your Discord through RustCord.

## What the AI can do

- See which servers, channels and DMs you have
- Read recent messages and search a server or DM
- Look up users
- **Ask** to send a message. RustCord shows you the exact message and where it's going, and nothing is sent unless you press **Send**. You can turn sending off completely in the plugin settings.

## Setting it up

1. Enable **DiscordMCP** in Settings → RustCord → Plugins.
2. Open its settings. You'll find a token and ready-made setup for Claude Code, Codex and JSON-based apps.
3. Paste the command or config into your AI app.

The server only listens on `127.0.0.1`, needs the token for every request and refuses requests from web pages. Treat the token like a password; you can make a new one at any time.

## A word of warning

Discord doesn't allow automating user accounts. Reading is low-risk, but letting an AI send lots of messages can get your account flagged, which is why every message needs your approval and sending is limited to 5 messages a minute.

### Risk mode

If you'd rather not approve every message, turn on **Risk mode** in the plugin's settings. AI apps then send straight away, and you get a small notice after each message. RustCord asks you to confirm before switching it on, and still stops at 15 messages a minute. This makes it more likely Discord flags your account, so only use it if you accept that.
