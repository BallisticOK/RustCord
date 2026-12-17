# Making RustCord plugins

RustCord can load your own plugins from a folder, without rebuilding anything. Plugins run in a **sandbox**: they can never see your password, login token or anything else on the Discord page, and they can only use the features you approve when you switch them on.

## Turning it on

1. Open **Settings → RustCord → Plugins**.
2. Switch on **Plugin Dev Mode**. RustCord creates a `plugins` folder for you.
3. Click **Open plugins folder**.
4. Put a file called `Something.plugin.js` in it. It shows up in the list straight away.
5. Switch it on and approve what it asks for.

When you save changes to the file, RustCord reloads the plugin automatically.

The plugins folder is at:

| System  | Folder                                           |
| ------- | ------------------------------------------------ |
| Windows | `%APPDATA%\RustCord\plugins`                     |
| macOS   | `~/Library/Application Support/RustCord/plugins` |
| Linux   | `~/.config/RustCord/plugins`                     |

Custom plugins need the RustCord desktop app. They don't run in the browser extension.

## Your first plugin

Files use the same naming as BetterDiscord: `Name.plugin.js`, starting with a comment that describes the plugin.

```js
/**
 * @name HelloWorld
 * @description Adds a /hello command
 * @version 1.0.0
 * @author You
 * @permissions commands
 */

module.exports = class HelloWorld {
    start(RC) {
        RC.commands.register({
            name: "hello",
            description: "Say hello",
            execute: () => ({ reply: "Hello from my first plugin!" })
        });
    }

    stop() {
        // Buttons, commands and styles you added are removed for you
    }
};
```

`start(RC)` runs when the plugin is switched on, `stop()` when it's switched off. `RC` is also available as a global.

## The header

| Tag            | Required           | What it's for                                                      |
| -------------- | ------------------ | ------------------------------------------------------------------ |
| `@name`        | yes                | The plugin's name                                                  |
| `@description` | yes                | One sentence about what it does                                    |
| `@version`     | yes                | Your version number                                                |
| `@author`      | yes                | You                                                                |
| `@permissions` | if needed          | Comma-separated list from the table below                          |
| `@network`     | if using `network` | Sites it may connect to, like `api.example.com` or `*.example.com` |
| `@website`     | no                 | Where people can find it                                           |

## Permissions

A plugin can only use what it lists in `@permissions`, and the user approves the list when switching it on. If you add a permission in an update, the user is asked again.

| Permission           | Lets the plugin                                                             |
| -------------------- | --------------------------------------------------------------------------- |
| _(none)_             | Store its own data, define settings, show toasts, copy text, open a channel |
| `notifications`      | Show notifications                                                          |
| `styles`             | Add CSS to change how Discord looks                                         |
| `commands`           | Add slash commands                                                          |
| `ui.buttons`         | Add buttons to the chat bar, the message hover bar and right-click menus    |
| `ui.modals`          | Open pop-up windows                                                         |
| `users.read`         | See public profile info: names and avatars                                  |
| `channels.read`      | See which server and channel is open, and their names                       |
| `messages.read`      | Read messages in channels you open                                          |
| `ui.messages`        | Show extra content under messages (receives those messages)                 |
| `messages.intercept` | Read and change your messages before they're sent                           |
| `messages.send`      | Send messages as you, at most 5 every 10 seconds                            |
| `network`            | Connect to the sites listed in `@network`, over https only                  |

Ask for as little as you can. People are much happier to switch on a plugin that only needs `commands` than one that wants `messages.read` and `network`.

## API reference

Every call returns a Promise, so use `await`.

### Data and settings

```js
await RC.data.set("count", 5);
const count = await RC.data.get("count");
await RC.data.delete("count");

await RC.settings.define([
    { key: "greeting", type: "string", label: "Greeting", default: "Hi" },
    { key: "loud", type: "boolean", label: "Shout it", default: false },
    { key: "size", type: "number", label: "Size", default: 3 },
    {
        key: "mood",
        type: "select",
        label: "Mood",
        default: "happy",
        options: [
            { label: "Happy", value: "happy" },
            { label: "Sleepy", value: "sleepy" }
        ]
    }
]);
const settings = await RC.settings.get();
RC.settings.onChange(newSettings => {
    /* ... */
});
```

Settings appear under **Details & settings** on the plugin's card.

### UI

```js
RC.ui.toast("Saved!", "success"); // "info", "success" or "error"
RC.ui.notify({ title: "Hey", body: "Something happened" }); // notifications

const buttonId = await RC.ui.addChatBarButton({
    // ui.buttons
    tooltip: "Wave",
    icon: "👋", // an emoji, or SVG path data for a 24x24 icon
    onClick: ({ channelId }) => RC.ui.toast("Wave!")
});

RC.ui.addMessageButton({
    // ui.buttons
    label: "Quote",
    icon: "💬",
    onClick: message => {
        /* message.id, message.channelId; plus content and author with messages.read */
    }
});

RC.ui.addContextMenuItem({
    // ui.buttons
    menu: "user", // "message", "user", "channel" or "guild"
    label: "Say hi",
    onClick: target => RC.ui.toast(`User ${target.id}`)
});

RC.ui.remove(buttonId); // remove anything you added
```

#### Pop-ups and custom UI

Plugins describe UI as plain objects, and RustCord draws them. This is how plugins get custom UI without being able to touch the page.

```js
const modal = await RC.ui.openModal({
    // ui.modals
    title: "My plugin",
    content: {
        type: "div",
        children: [
            { type: "h3", children: "Hello!" },
            { type: "p", props: { style: { color: "hotpink" } }, children: "Styled text" },
            { type: "input", props: { placeholder: "Type here", onInput: e => console.log(e.value) } },
            { type: "button", props: { onClick: () => RC.ui.closeModal(modal) }, children: "Close" }
        ]
    },
    actions: [{ text: "OK", variant: "primary" }]
});
```

Allowed tags: `div span p b i u s strong em small mark code pre blockquote h1–h6 ul ol li br hr a img button input textarea select option label form details summary table thead tbody tr th td progress`.

Allowed props: `className style title alt src href value defaultValue checked defaultChecked placeholder disabled type min max step rows cols colSpan rowSpan open width height selected name`, plus the events `onClick onChange onInput onSubmit`. Event handlers receive `{ value, checked }`.

Images and links must use `https://` (images may also be `data:image/...`). Links open in your browser. `url()` isn't allowed in inline styles.

#### Content under messages

```js
RC.ui.addMessageAccessory(message => {
    // ui.messages
    if (!message.content.includes("cat")) return null;
    return { type: "small", children: "🐱 cat detected" };
});
```

### Styles

```js
RC.styles.set(`.someClass { color: red; }`); // styles
RC.styles.clear();
```

### Commands

```js
RC.commands.register({
    // commands
    name: "roll",
    description: "Roll a dice",
    options: [{ name: "sides", type: "integer", description: "How many sides", required: false }],
    execute: ({ options, channelId }) => {
        const n = Math.ceil(Math.random() * (options.sides ?? 6));
        return { reply: `You rolled ${n}` }; // only you see a reply
        // return { send: `I rolled ${n}` };             // sends it for real, needs messages.send
    }
});
```

Option types: `string`, `integer`, `number`, `boolean`, `user`, `channel`.

### Messages

```js
RC.messages.onCreate(message => {}); // messages.read
RC.messages.onUpdate(message => {});
RC.messages.onDelete(({ id, channelId }) => {});
const recent = await RC.messages.getRecent(channelId, 50);

await RC.messages.send(channelId, "Hello!"); // messages.send

RC.messages.onBeforeSend(({ channelId, content }) => {
    // messages.intercept
    return { content: content.replace(/teh/g, "the") }; // or { cancel: true }
});
```

A message looks like:

```js
{
    id, channelId, guildId, content, timestamp, editedTimestamp,
    author: { id, username, globalName, bot, avatarUrl },
    attachments: [{ url, filename, contentType, size }],
    replyToId
}
```

### Users, channels and servers

```js
await RC.users.me(); // users.read
await RC.users.get(userId);
await RC.channels.current(); // channels.read
await RC.channels.get(channelId);
await RC.guilds.get(guildId);
RC.channels.onSelect(({ channelId, guildId }) => {});
```

Plugins never get emails, phone numbers, tokens or account settings.

### Network

```js
// @permissions network
// @network api.example.com
const res = await RC.net.fetch("https://api.example.com/data", {
    method: "GET",
    headers: { Accept: "application/json" }
});
if (res.ok) console.log(await res.json());
```

Only `https://` and only the sites in `@network`. Local network addresses are always blocked, responses are limited to 5 MB, and redirects aren't followed.

### Other

```js
RC.clipboard.copy("text");
RC.navigate(channelId, messageId); // messageId is optional
```

## Debugging

- `console.log()` output appears under **Details & settings → Console** on the plugin's card, and in Discord's DevTools console.
- If `start()` throws, the error shows on the card.
- A plugin that stops responding for 30 seconds, for example because of an endless loop, is stopped automatically. Discord keeps running normally either way.

## How the sandbox keeps people safe

- Each plugin runs in a background worker inside an isolated frame. The browser itself gives it a separate, empty origin, so it can't read Discord's page, cookies, local storage or databases, which is where your login lives.
- Its internet access is blocked at the browser level. The `network` permission goes through RustCord, which only allows the sites the user approved.
- Everything else goes through the `RC` API, and RustCord checks the plugin's approved permissions on every single call.
- Plugin UI is plain data. RustCord only draws safe tags and attributes, so a plugin can't inject scripts into Discord.
- Message sending is rate limited so a plugin can't spam from your account.

What the sandbox can't do is decide whether a plugin is _honest_. A plugin you allow to read messages and connect to a website could send those messages to that website. The permission prompt warns about this combination. Only switch on plugins from people you trust.

## Sharing it with the community

Finished plugins and themes can be shared with everyone, so anyone can install them without turning on Plugin Dev Mode. Plugins are under **Settings → RustCord → Plugins → Community** and themes are under **Settings → RustCord → Themes → Community**.

1. Go to [rustcord.site/store/submit](https://rustcord.site/store/submit) and sign in with Discord.
2. Upload your `.plugin.js` file (or a theme's `.css` file, with the same `/** @name ... */` header) and add a note for the reviewer if it asks for any high-risk permissions.
3. It's reviewed by hand. Once approved it's signed with RustCord's key and shows up in everyone's Community tab and gets its own page on rustcord.site. If it's turned down, the reason shows on your submit page.

To ship an update, raise `@version` and submit the file again. The old version stays up until the update is approved, and people who installed it see an **Update** button.

Things that get a submission turned down: minified or obfuscated code, permissions it doesn't need, sending data somewhere without saying so, and anything that automates accounts or spams people.

RustCord only installs store files whose signature checks out, and checks them again every time it starts, so nothing reaches people without being reviewed.

## Examples

See the [example plugins](../examples/plugins) folder.
