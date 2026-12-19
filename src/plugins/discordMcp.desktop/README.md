# DiscordMCP

Lets AI apps that speak the [Model Context Protocol](https://modelcontextprotocol.io) (Claude Code, Claude Desktop, Codex, Cursor and others) use your Discord through RustCord.

## What the AI can do

### Read (always allowed)

- Your account, the channel you have open, your servers, channels, DMs, roles and loaded members (with online status)
- Messages in channels, threads, forum posts and DMs, single messages in full, pinned messages and threads
- Search a server or DM
- What's unread and your recent mentions ("what did I miss?")
- Look at images people posted
- Your Bookmarks and scheduled messages

### On your own screen (no approval needed, nobody else sees it)

- Open a channel or jump to a message
- **Draft a message**: type text into your message box without sending it, so you can check it and press Enter yourself
- Bookmark a message
- Show a server invite. You decide whether to join.

### Actions (you approve each one)

Send a message or reply, schedule a message, upload a file, add or remove a reaction, edit or delete your own messages, and change your status or custom status. RustCord shows you exactly what will happen, and nothing happens unless you press the button. Turn **Allow actions** off to block all of these.

### Extra-risky actions (off by default, always ask)

Start a new DM, send a friend request, leave a server, and time out, kick or ban members (only where you already have the permission). Turn on **Extra-risky actions** in the settings to offer them. They always ask, even in risk mode.

## Setting it up

1. Enable **DiscordMCP** in Settings → RustCord → Plugins.
2. Open its settings. You'll find a token and ready-made setup for Claude Code, Codex and JSON-based apps.
3. Paste the command or config into your AI app.

The server only listens on `127.0.0.1`, needs the token for every request and refuses requests from web pages. Treat the token like a password; you can make a new one at any time.

### Remote access through Tailscale Serve

AI apps on another device can reach DiscordMCP through a reverse proxy you control, such as Tailscale Serve:

```bash
tailscale serve --bg --https=47824 http://127.0.0.1:47823
```

Then add the Serve host, including its port, to **Allowed Hosts** in the plugin settings, e.g. `my-pc.my-tailnet.ts.net:47824`. Point the AI app at `https://my-pc.my-tailnet.ts.net:47824/mcp` with the same token.

Only allow hosts you control, keep Serve tailnet-only (do not use Funnel or port forwarding for this), and remember the token still grants full read access to your Discord.

### Sessions and the connect popup

The server speaks MCP Streamable HTTP. `initialize` returns an `Mcp-Session-Id` header; send it on later
requests and they count as the same app. An unknown or expired id (for example after Discord restarts) gets
HTTP 404, which tells the app to send `initialize` again. Requests without an id still work.

The "connected to Discord through RustCord" popup only shows for `initialize`, at most once every 5 minutes
per app. Turn it off in the plugin settings, or list app names there to keep quiet.

## A word of warning

Discord doesn't allow automating user accounts. Reading is low-risk, but letting an AI act for you a lot can get your account flagged. That's why actions need your approval and are limited to 10 a minute.

### Risk mode

If you'd rather not approve every action, turn on **Risk mode** in the plugin's settings. AI apps then act straight away, and you get a small notice after each one. RustCord asks you to confirm before switching it on, still stops at 20 actions a minute, and the extra-risky actions keep asking. This makes it more likely Discord flags your account, so only use it if you accept that.

#### Hiding the notice for trusted apps

A script that changes your status every few seconds makes a lot of notices. In **Don't show action popups for
these apps/tools**, list entries separated by commas:

- `discord-status-changer:set_status` hides the notice for one tool from one app
- `discord-status-changer:*` hides it for every tool from that app

The app name is the one it sends when it connects (`clientInfo.name`). Sending, scheduling, editing or deleting
messages, uploading files, moderation, leaving servers, opening DMs and friend requests always show the notice,
whatever the list says. The list never skips an approval prompt, and only applies in risk mode.

#### Action log

Every action is written to the **Action log** at the bottom of the plugin's settings, including the ones whose
notice was hidden, the ones you approved or turned down, and the ones that failed. It keeps the last 500.
