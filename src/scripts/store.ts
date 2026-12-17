// Browser-side helpers for the store pages. Runs in the visitor's browser only.

import { CLOUD_URL } from "./constants";

export const STORE_API = `${CLOUD_URL}/v1/store`;
export const STORE_REDIRECT = "https://rustcord.site/auth/callback";

const SESSION_KEY = "rustcord-store-session";

export interface StoreUser {
    id: string;
    name: string;
    avatar: string;
}

export interface Session {
    token: string;
    user: StoreUser;
    owner: boolean;
}

export interface StoreMeta {
    name: string;
    description: string;
    version: string;
    website?: string;
    permissions: string[];
    network: string[];
}

export interface StoreRelease {
    meta: StoreMeta;
    sha256: string;
    size: number;
    signature?: string;
    notes?: string;
    at: number;
}

export interface StoreItem {
    id: string;
    kind: "plugin" | "theme";
    author: StoreUser;
    live: StoreRelease | null;
    pending: StoreRelease | null;
    status: "pending" | "live" | "rejected" | "removed";
    reviewNote?: string;
    createdAt: number;
    updatedAt: number;
    pendingCode?: string;
    liveCode?: string;
}

export type ItemKind = "plugin" | "theme";

export interface StoreListing extends Omit<StoreMeta, "website"> {
    id: string;
    kind: "plugin" | "theme";
    author: StoreUser;
    website?: string;
    sha256: string;
    size: number;
    updated: number;
    installs: number;
}

export const ITEM_PATHS: Record<ItemKind, string> = {
    plugin: "/plugins/community/",
    theme: "/themes/"
};

/** The item's own page */
export const itemUrl = (item: Pick<StoreListing, "kind" | "id">) => ITEM_PATHS[item.kind] + item.id;

export const ITEM_ID_PATTERN = /^[a-z0-9-]{2,40}$/;

export async function fetchListings(): Promise<StoreListing[]> {
    const res = await fetch(STORE_API);
    if (!res.ok) throw new Error(`The server answered ${res.status}`);
    return (await res.json()).items;
}

// Same list and risk levels as the client
export const PERMISSIONS: Record<string, [label: string, risk: "low" | "medium" | "high"]> = {
    notifications: ["Show notifications", "low"],
    styles: ["Change how Discord looks with CSS", "low"],
    commands: ["Add slash commands", "low"],
    "ui.buttons": ["Add buttons to the chat bar, message hover bar and right-click menus", "low"],
    "ui.modals": ["Open pop-up windows", "low"],
    "users.read": ["See public profile info of users", "medium"],
    "channels.read": ["See which server and channel you have open", "medium"],
    "messages.read": ["Read messages in the channels you open", "high"],
    "ui.messages": ["Show extra content under messages", "high"],
    "messages.intercept": ["Read and change your messages before they're sent", "high"],
    "messages.send": ["Send messages as you", "high"],
    network: ["Connect to the internet, only to listed sites", "high"]
};

export function getSession(): Session | null {
    try {
        return JSON.parse(localStorage.getItem(SESSION_KEY) ?? "null");
    } catch {
        return null;
    }
}

export function setSession(s: Session | null) {
    if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    else localStorage.removeItem(SESSION_KEY);
}

/** Calls the store API, e.g. api("/me") for /v1/store/me */
export const api = <T = any>(path: string, init: RequestInit & { json?: unknown } = {}) =>
    cloudApi<T>(`/v1/store${path}`, init);

/** Calls any Cloud endpoint with the signed-in store session, e.g. cloudApi("/v1/admin/overview") */
export async function cloudApi<T = any>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
    const session = getSession();
    const headers: Record<string, string> = { ...(init.headers as Record<string, string>) };
    if (session) headers.Authorization = `Bearer ${session.token}`;
    if (init.json !== undefined) {
        headers["Content-Type"] = "application/json";
        init.body = JSON.stringify(init.json);
    }

    const res = await fetch(CLOUD_URL + path, { ...init, headers });
    if (res.status === 401) setSession(null);
    if (res.status === 204) return undefined as T;

    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error ?? `The store answered ${res.status}`);
    return data;
}

export async function signIn() {
    const { clientId } = await fetch(`${CLOUD_URL}/v1/oauth/settings`).then(r => r.json());
    const state = crypto.randomUUID();
    sessionStorage.setItem("rustcord-store-state", state);
    sessionStorage.setItem("rustcord-store-return", location.pathname + location.search + location.hash);

    const url = new URL("https://discord.com/oauth2/authorize");
    url.search = new URLSearchParams({
        client_id: clientId,
        response_type: "code",
        scope: "identify",
        redirect_uri: STORE_REDIRECT,
        state,
        prompt: "none"
    }).toString();
    location.href = url.href;
}

export async function signOut() {
    await api("/logout", { method: "POST" }).catch(() => {});
    setSession(null);
    location.reload();
}

/** Tiny DOM builder that only ever sets text, never HTML, so submitted content can't inject markup */
export function h<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    props: Partial<Record<string, string | boolean | ((e: Event) => void)>> | null = null,
    ...children: (Node | string | null | undefined | false)[]
): HTMLElementTagNameMap[K] {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props ?? {})) {
        if (v === undefined || v === false) continue;
        if (typeof v === "function") el.addEventListener(k.replace(/^on/, "").toLowerCase(), v);
        else if (k === "class") el.className = String(v);
        else if (k === "href" || k === "src") {
            // Only allow web links
            if (/^https?:\/\//.test(String(v)) || String(v).startsWith("/") || String(v).startsWith("#"))
                el.setAttribute(k, String(v));
        } else el.setAttribute(k, v === true ? "" : String(v));
    }
    for (const c of children) if (c != null && c !== false) el.append(c);
    return el;
}

export function permissionChips(permissions: string[], network: string[] = []) {
    const wrap = h("div", { class: "chips" });
    for (const p of permissions) {
        const [label, risk] = PERMISSIONS[p] ?? [p, "high"];
        wrap.append(h("span", { class: `chip chip-${risk}`, title: label }, p));
    }
    if (network.length)
        wrap.append(h("span", { class: "chip", title: "Sites it can connect to" }, `🌐 ${network.join(", ")}`));
    return wrap;
}

export const fmtDate = (ms: number) =>
    new Date(ms).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
export const fmtSize = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`;

/** Reads the /** @name ... *\/ header the same way the store does, for a live preview */
export function parseHeader(code: string) {
    const header = code.match(/^\s*\/\*\*([\s\S]*?)\*\//)?.[1];
    if (header == null) return { error: "The file has to start with a /** @name ... */ header" };
    const tags: Record<string, string> = {};
    for (const [, key, value] of header.matchAll(/^\s*\*?\s*@(\w+)[ \t]+(.+?)\s*$/gm)) tags[key.toLowerCase()] = value;
    const list = (s = "") =>
        s
            .split(/[\s,]+/)
            .map(x => x.trim())
            .filter(Boolean);
    const meta = {
        name: tags.name ?? "",
        description: tags.description ?? "",
        version: tags.version ?? "",
        permissions: list(tags.permissions),
        network: list(tags.network)
    };
    if (!meta.name || !meta.description || !meta.version)
        return { meta, error: "The header needs @name, @description and @version" };
    const unknown = meta.permissions.find(p => !(p in PERMISSIONS));
    if (unknown) return { meta, error: `Unknown permission "${unknown}"` };
    return { meta };
}
