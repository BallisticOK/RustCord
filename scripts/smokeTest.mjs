#!/usr/bin/env node
// Installs the debug app on the connected phone or emulator and checks everything that works without a Discord account.
// Usage: scripts/smokeTest.mjs <debug apk> <folder for screenshots>

import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

import { connect } from './cdp.mjs';

const [apk, shots] = process.argv.slice(2);
const app = 'site.rustcord.android.dbg';
const activity = `${app}/site.rustcord.android.MainActivity`;

mkdirSync(shots, { recursive: true });

const adb = (...args) => execFileSync('adb', args, { maxBuffer: 1 << 26 });
const shell = command => adb('shell', command).toString().trim();
const screenshot = name => writeFileSync(join(shots, `${name}.png`), adb('exec-out', 'screencap', '-p'));
const isInFront = () => /ResumedActivity.*site\.rustcord/.test(shell('dumpsys activity activities'));
const screenText = () => {
    shell('uiautomator dump /sdcard/ui.xml');
    return shell('cat /sdcard/ui.xml');
};

async function waitFor(what, check, seconds = 90) {
    const end = Date.now() + seconds * 1000;
    let last;
    while (Date.now() < end) {
        try {
            last = await check();
            if (last) return last;
        } catch (e) {
            last = e.message;
        }
        await delay(1000);
    }
    throw new Error(`Timed out: ${what} (last: ${last})`);
}

let failed = 0;
let page;
async function test(name, run) {
    try {
        const detail = await run();
        console.log(`PASS ${name}${detail ? `: ${detail}` : ''}`);
    } catch (e) {
        failed++;
        console.log(`FAIL ${name}: ${e.message}`);
        try { screenshot(`failed-${failed}`); } catch { }
    }
}
const check = (ok, message) => {
    if (!ok) throw new Error(message);
};
const isDiscord = { matches: ({ url }) => url.startsWith('https://discord.com/') };

adb('install', '-r', apk);
shell(`pm clear ${app}`);
adb('logcat', '-c');
shell(`am start -W -n ${activity}`);
await waitFor('app in front', isInFront, 20);
screenshot('0-loading');

await test('first start downloads RustCord and opens Discord', async () => {
    page = await waitFor('Discord page', () => connect(isDiscord), 240);
    const url = await waitFor('login form', () => page.evaluate('document.querySelector("input[name=email]") && location.href'), 120);
    await waitFor('"Opening Discord App" to go away', () => page.evaluate('!document.body.innerText.includes("Opening Discord App")'), 30);
    check(isInFront(), 'another app was opened');
    return url;
});
screenshot('1-login');

if (page) {
    await test('plugins started and none crashed', async () => {
        const names = await waitFor('started plugins', () => page.evaluate(
            'Object.values(RustCord.Plugins.plugins).filter(p => p.started).map(p => p.name).join(", ")'));
        const crashed = await page.evaluate('JSON.stringify(RustCord.Plugins.crashedPlugins.map(p => p.name + ": " + p.error))');
        check(crashed === '[]', crashed);
        return `${names.split(', ').length} running`;
    });
    await test('RustCord ran before Discord and captured its code', async () => {
        await waitFor('modules', () => page.evaluate('!!RustCord.Webpack.wreq && !!RustCord.Webpack.Common.FluxDispatcher'), 30);
        return page.evaluate('RustCord.WebpackPatcher.patches.length + " patches waiting for code that loads after signing in"');
    });
    await test('Discord allows voice and video', () => {
        const log = adb('logcat', '-d', '-s', 'RustCord:V').toString();
        check(log.includes('[BUILD INFO]'), 'Discord did not log anything');
        check(!log.includes('WebRTC is not supported'), log.match(/WebRTC is not supported[^@]*/)?.[0]);
        const broken = log.match(/Patch by RustCordPocket[^@]*/)?.[0];
        check(!broken, broken);
    });
    await test('styles are in the page', async () => {
        const size = await page.evaluate('document.getElementById("rustcord-android-css")?.textContent.length ?? 0');
        check(size > 10000, `${size} characters`);
    });
    await test('settings entry and QuickCSS editor', async () => {
        check(await page.evaluate('RustCord.Plugins.plugins.Settings.customEntries.some(e => e.key === "rustcord_android")'), 'no settings entry');
        await page.evaluate('RustCordNative.quickCss.set("/* saved css */").then(() => void RustCordNative.quickCss.openEditor())');
        const ui = await waitFor('QuickCSS editor', () => {
            const text = screenText();
            return text.includes('saved css') && text;
        }, 20);
        screenshot('2-quickcss');
        // The editor ignores the back button so nobody loses their work, so press Cancel
        const [, x1, y1, x2, y2] = ui.match(/text="Cancel"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/i);
        shell(`input tap ${(+x1 + +x2) / 2} ${(+y1 + +y2) / 2}`);
        await waitFor('editor to close', () => !screenText().includes('saved css'), 10);
    });
    await test('a link cannot run code', async () => {
        shell(`am start -W -a android.intent.action.VIEW -d 'https://discord.com/%22);window.pwned=1;(%22' -n ${activity}`);
        await delay(3000);
        check(!await page.evaluate('!!window.pwned'), 'the code in the link ran');
    });
    await page.close().catch(() => { });
}

await test('restart is clean', async () => {
    shell(`am force-stop ${app}`);
    const start = Date.now();
    shell(`am start -W -n ${activity}`);
    page = await waitFor('Discord page', () => connect(isDiscord), 60);
    await waitFor('login form', () => page.evaluate('!!document.querySelector("input[name=email]")'), 90);
    return `${Math.round((Date.now() - start) / 1000)} s`;
});

await test('app settings open', async () => {
    await page.evaluate('void RustCordAndroidNative.openSettings()');
    await waitFor('settings', () => screenText().includes('Use desktop layout'), 20);
    screenshot('3-settings');
    shell('input keyevent KEYCODE_BACK');
    shell('cmd uimode night yes');
    await page.evaluate('void RustCordAndroidNative.openSettings()');
    await waitFor('settings in dark mode', () => screenText().includes('Use desktop layout'), 20);
    screenshot('3-settings-dark');
    shell('input keyevent KEYCODE_BACK');
});

await test('updater finds the newest client', async () => {
    await page.evaluate('void RustCordAndroidNative.openUpdater()');
    await waitFor('updater result', () => /Up to date|Update available/.test(screenText()), 30);
    screenshot('4-updater');
    shell('input keyevent KEYCODE_BACK');
});

await test('saving a file opens the file picker', async () => {
    await page.evaluate(`(() => {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob(["hello"], { type: "application/json" }));
        a.download = "rustcord-backup.json";
        a.click();
        URL.revokeObjectURL(a.href);
    })()`);
    await waitFor('file picker', () => screenText().includes('rustcord-backup'), 30);
    screenshot('5-save');
    for (let i = 0; i < 3 && !isInFront(); i++) {
        shell('input keyevent KEYCODE_BACK');
        await delay(1500);
    }
});

await test('microphone asks for permission first, then works', async () => {
    const record = 'void navigator.mediaDevices.getUserMedia({ audio: true }).then(() => window.mic = "on", e => window.mic = e.name)';
    await page.evaluate(record);
    await waitFor('Android permission question', () => /record audio/i.test(screenText()), 20);
    screenshot('6-microphone');
    shell('input keyevent KEYCODE_BACK');
    await waitFor('refusal', () => page.evaluate('window.mic === "NotAllowedError"'), 20);
    shell(`pm grant ${app} android.permission.RECORD_AUDIO`);
    await page.evaluate(record);
    await waitFor('microphone', async () => {
        const mic = await page.evaluate('window.mic');
        check(mic === 'on', mic);
        return true;
    }, 20);
});

await test('back button keeps the app running in the background', async () => {
    shell(`am start -W -n ${activity}`);
    await delay(1000);
    const before = shell(`pidof ${app}`);
    shell('input keyevent KEYCODE_BACK');
    await waitFor('home screen', () => !isInFront(), 20);
    check(shell(`pidof ${app}`) === before, 'the app was closed');
});

await test('no crashes', () => {
    const crashes = adb('logcat', '-d', '-b', 'crash').toString();
    check(!crashes.includes('site.rustcord'), crashes.slice(0, 3000));
});

await page?.close().catch(() => { });
writeFileSync(join(shots, 'logcat.txt'), adb('logcat', '-d', '-s', 'RustCord:V', 'AndroidRuntime:E'));
console.log(failed ? `${failed} failed` : 'All passed');
process.exit(failed ? 1 : 0);
