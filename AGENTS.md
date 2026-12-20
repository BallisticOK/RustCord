# RustCord Pocket (Android)

An Android app that opens discord.com in a WebView and runs RustCord's web build (`browser.js`) in it. See [README.md](README.md) for where things are and how to test.

- Package `site.rustcord.android` must never change, and neither may the signing key: phones refuse updates that change either.
- Anything from a link, an intent or the page is untrusted. Quote it with `JSONObject.quote` before it goes into `evaluateJavascript`.
- `RustCordAndroidNative` is visible to frames embedded in Discord. Never let it return private data or act without showing something to the user.
- Do network and file work off the main thread.
- Never ask for, store or commit Discord tokens. Test signed-in features with a person at the phone.
- Pull in Vendroid's fixes from the `upstream` remote. Never push there.
- Commits end with `Assisted-by: <model>`.
