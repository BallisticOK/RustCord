/*
 * RustCord, a Discord client mod
 * Copyright (c) 2026 RustCord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// How the sandbox works:
// Each custom plugin gets a hidden <iframe sandbox="allow-scripts">. Without allow-same-origin the frame has an opaque origin,
// so the browser itself stops it from touching Discord's page, cookies, localStorage or IndexedDB, where the login lives.
// Its own CSP also blocks all network access. The frame only starts a Web Worker, and the plugin runs inside that worker,
// so an endless loop can't freeze Discord. The only way out is a MessagePort to RustCord, where every call is permission checked.

/** Runs inside the worker. Plain JavaScript, kept dependency free on purpose */
const WORKER_SOURCE = String.raw`
"use strict";
let port, instance;
const pending = new Map();
const callbacks = new Map();
const listeners = new Map();
let seq = 0, cbSeq = 0;

function reg(fn) {
    const id = "cb" + (++cbSeq);
    callbacks.set(id, fn);
    return id;
}

function ser(value, depth = 0) {
    if (depth > 64) throw new Error("Value is nested too deeply");
    if (typeof value === "function") return { __cb: reg(value) };
    if (Array.isArray(value)) return value.map(v => ser(v, depth + 1));
    if (value && typeof value === "object") {
        const out = {};
        for (const key of Object.keys(value)) out[key] = ser(value[key], depth + 1);
        return out;
    }
    return value;
}

function call(method, ...args) {
    return new Promise((resolve, reject) => {
        const id = ++seq;
        pending.set(id, { resolve, reject });
        port.postMessage({ t: "call", id, method, args: ser(args) });
    });
}

function on(name, fn) {
    if (typeof fn !== "function") throw new TypeError("Expected a function");
    if (!listeners.has(name)) listeners.set(name, new Set());
    listeners.get(name).add(fn);
    call("events.subscribe", name).catch(e => console.error(e));
    return () => listeners.get(name).delete(fn);
}

const stringify = x => {
    if (typeof x === "string") return x;
    if (x instanceof Error) return x.stack || String(x);
    try { return JSON.stringify(x); } catch { return String(x); }
};
for (const level of ["log", "info", "warn", "error", "debug"]) {
    console[level] = (...args) => port && port.postMessage({ t: "log", level, args: args.map(stringify) });
}

const RC = Object.freeze({
    data: Object.freeze({
        get: key => call("data.get", key),
        set: (key, value) => call("data.set", key, value),
        delete: key => call("data.delete", key)
    }),
    settings: Object.freeze({
        define: schema => call("settings.define", schema),
        get: () => call("settings.get"),
        onChange: fn => on("settingsChange", fn)
    }),
    ui: Object.freeze({
        toast: (text, type) => call("ui.toast", text, type),
        notify: options => call("ui.notify", options),
        openModal: options => call("ui.openModal", options),
        closeModal: id => call("ui.closeModal", id),
        addChatBarButton: options => call("ui.addChatBarButton", options),
        addMessageButton: options => call("ui.addMessageButton", options),
        addContextMenuItem: options => call("ui.addContextMenuItem", options),
        addMessageAccessory: render => call("ui.addMessageAccessory", render),
        remove: id => call("ui.remove", id)
    }),
    styles: Object.freeze({
        set: css => call("styles.set", css),
        clear: () => call("styles.set", "")
    }),
    commands: Object.freeze({
        register: command => call("commands.register", command),
        unregister: name => call("commands.unregister", name)
    }),
    messages: Object.freeze({
        onCreate: fn => on("messageCreate", fn),
        onUpdate: fn => on("messageUpdate", fn),
        onDelete: fn => on("messageDelete", fn),
        getRecent: (channelId, limit) => call("messages.getRecent", channelId, limit),
        send: (channelId, content) => call("messages.send", channelId, content),
        onBeforeSend: fn => call("messages.onBeforeSend", fn)
    }),
    users: Object.freeze({
        me: () => call("users.me"),
        get: id => call("users.get", id)
    }),
    channels: Object.freeze({
        current: () => call("channels.current"),
        get: id => call("channels.get", id),
        onSelect: fn => on("channelSelect", fn)
    }),
    guilds: Object.freeze({
        get: id => call("guilds.get", id)
    }),
    net: Object.freeze({
        fetch: async (url, options) => {
            const res = await call("net.fetch", url, options);
            return Object.freeze({
                ...res,
                ok: res.status >= 200 && res.status < 300,
                text: async () => res.body,
                json: async () => JSON.parse(res.body)
            });
        }
    }),
    clipboard: Object.freeze({
        copy: text => call("clipboard.copy", text)
    }),
    navigate: (channelId, messageId) => call("navigate", channelId, messageId)
});

async function onPortMessage({ data }) {
    switch (data.t) {
        case "result": {
            const p = pending.get(data.id);
            if (!p) return;
            pending.delete(data.id);
            data.ok ? p.resolve(data.value) : p.reject(new Error(data.error));
            break;
        }
        case "invoke": {
            try {
                const fn = callbacks.get(data.cb);
                if (!fn) throw new Error("Unknown callback");
                const value = await fn(...(data.args || []));
                port.postMessage({ t: "invokeResult", id: data.id, ok: true, value: ser(value) });
            } catch (e) {
                port.postMessage({ t: "invokeResult", id: data.id, ok: false, error: stringify(e) });
            }
            break;
        }
        case "event":
            for (const fn of listeners.get(data.name) || []) {
                try { fn(data.payload); } catch (e) { console.error(e); }
            }
            break;
        case "ping":
            port.postMessage({ t: "pong" });
            break;
        case "start":
            try {
                const module = { exports: {} };
                new Function("module", "exports", "RC", data.code + "\n//# sourceURL=rustcord-plugin:///" + encodeURIComponent(data.fileName))(module, module.exports, RC);
                const Plugin = module.exports.default || module.exports;
                instance = typeof Plugin === "function" ? new Plugin(RC) : Plugin;
                if (instance && typeof instance.start === "function") await instance.start(RC);
                port.postMessage({ t: "started" });
            } catch (e) {
                port.postMessage({ t: "startError", error: stringify(e) });
            }
            break;
        case "stop":
            try {
                if (instance && typeof instance.stop === "function") await instance.stop();
            } catch (e) {
                console.error(e);
            }
            port.postMessage({ t: "stopped" });
            break;
    }
}

self.RC = RC;
self.onmessage = e => {
    if (port || !e.data || e.data.t !== "init" || !e.ports[0]) return;
    port = e.ports[0];
    port.onmessage = onPortMessage;
    port.postMessage({ t: "ready" });
};
`;

const SANDBOX_CSP = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:; worker-src blob:";

function buildSrcdoc() {
    // Escape "<" so the worker source can never close the surrounding <script> tag
    const worker = JSON.stringify(WORKER_SOURCE).replace(/</g, "\\u003c");
    // Discord's CSP has a nonce, which makes the browser ignore 'unsafe-inline'. The srcdoc frame inherits that CSP,
    // so its script has to carry the page's nonce to be allowed to run
    const nonce = (document.querySelector("script[nonce]") as HTMLScriptElement | null)?.nonce?.replace(/[^\w+/=-]/g, "") ?? "";
    return `<!doctype html><meta http-equiv="Content-Security-Policy" content="${SANDBOX_CSP}"><script${nonce ? ` nonce="${nonce}"` : ""}>
const worker = new Worker(URL.createObjectURL(new Blob([${worker}], { type: "text/javascript" })));
let connected = false;
addEventListener("message", e => {
    if (connected || e.source !== parent || e.data !== "rc-init" || !e.ports[0]) return;
    connected = true;
    worker.postMessage({ t: "init" }, [e.ports[0]]);
});
</script>`;
}

export interface Sandbox {
    port: MessagePort;
    destroy(): void;
}

/** Creates an isolated frame + worker for one plugin and resolves once it's ready to receive the plugin code */
export function createSandbox(onMessage: (data: any) => void): Promise<Sandbox> {
    return new Promise((resolve, reject) => {
        const iframe = document.createElement("iframe");
        iframe.setAttribute("sandbox", "allow-scripts");
        iframe.setAttribute("aria-hidden", "true");
        iframe.tabIndex = -1;
        iframe.style.cssText = "position:fixed;width:0;height:0;border:0;visibility:hidden;pointer-events:none";
        iframe.srcdoc = buildSrcdoc();

        const channel = new MessageChannel();
        const destroy = () => {
            channel.port1.close();
            iframe.remove();
        };

        const timeout = setTimeout(() => {
            destroy();
            reject(new Error("The plugin sandbox didn't start. Custom plugins need the RustCord desktop app."));
        }, 10_000);

        channel.port1.onmessage = ({ data }) => {
            if (data?.t === "ready") {
                clearTimeout(timeout);
                resolve({ port: channel.port1, destroy });
                return;
            }
            onMessage(data);
        };

        iframe.addEventListener("load", () => {
            iframe.contentWindow?.postMessage("rc-init", "*", [channel.port2]);
        }, { once: true });

        document.body.append(iframe);
    });
}
