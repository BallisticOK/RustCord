import { EmbedBuilder } from "discord.js";

import { config } from "./config.js";

export const embed = () => new EmbedBuilder().setColor(config.color);

export async function fetchJson(url, ms = 8000) {
    const res = await fetch(url, {
        headers: { "User-Agent": "RustCordBot (+https://rustcord.site)" },
        signal: AbortSignal.timeout(ms)
    });
    if (!res.ok) throw new Error(`${url} returned ${res.status}`);
    return res.json();
}

// Small time-based cache for things fetched from GitHub and Cloud
export function cached(fn, ms) {
    let value, at = 0, pending;
    return async () => {
        if (value !== undefined && Date.now() - at < ms) return value;
        pending ??= fn().then(v => { value = v; at = Date.now(); return v; }).finally(() => { pending = undefined; });
        return pending;
    };
}

export async function modLog(guild, e) {
    const channel = guild.channels.cache.get(config.channels.modLog);
    if (!channel) return;
    await channel.send({ embeds: [e], allowedMentions: { parse: [] } }).catch(err => console.error("mod log:", err.message));
}

export const isStaff = member =>
    member?.id === config.ownerId ||
    member?.roles?.cache?.has(config.roles.mod) ||
    member?.roles?.cache?.has(config.roles.owner);

export const ts = (date, style = "R") => `<t:${Math.floor(new Date(date).getTime() / 1000)}:${style}>`;

export const clip = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
