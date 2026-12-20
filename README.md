# RustCord Pocket

RustCord for Android: Discord's website in its own app, with RustCord's plugins and themes built in.

**Experimental.** There is no public release yet.

## Good to know

- This is Discord's mobile website, not Discord's Android app. It is slower and has no push notifications.
- Plugins that need the desktop app, such as DiscordMCP, don't work here. Community plugins and themes can't be installed here yet either.
- RustCord updates itself inside the app. When the app itself has a new version, it tells you.
- It needs Android 7 or newer.

## For developers

| What | Where |
|---|---|
| The app | `app/src/main/java/site/rustcord/android/` |
| Code that runs on Discord's page | `app/src/main/res/raw/android_script.js` |
| RustCord itself | the [`main`](https://github.com/BallisticOK/RustCord/tree/main) branch, downloaded as `browser.js` and `browser.css` |

Every push to `android` builds the app and tests it on an emulator. The APK and screenshots are attached to the run. Nothing is released until someone runs the **Android** workflow by hand with **release** switched on.

With a phone or emulator connected, `./gradlew installDebug` installs the debug version next to the normal one, `node scripts/smokeTest.mjs <apk> <folder>` runs the tests, and `node scripts/cdp.mjs eval "location.href"` runs code on the page.

## Credits

Based on [Vendroid](https://github.com/Vencord/Vendroid) by Vendicated and contributors. GPL-3.0, see [LICENSE](LICENSE).
