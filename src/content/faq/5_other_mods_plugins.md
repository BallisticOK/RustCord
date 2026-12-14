---
title: Can I use BetterDiscord plugins?
tags: betterdiscord, plugins, bd, custom, plugin.js
---

Not directly. RustCord custom plugins use the same `Name.plugin.js` file names as BetterDiscord, but they run in a safe sandbox with their own API, so BetterDiscord plugins need a small rewrite.

Chances are there's already a built-in plugin that does what you want. If not, the [plugin guide](/docs) shows how to make your own.
