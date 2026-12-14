import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } from "discord.js";

import { config } from "../config.js";
import { createLogger } from "./logger.js";

const log = createLogger("util");

export const embed = () => new EmbedBuilder().setColor(config.color);

export const linkButtons = (...pairs) =>
    new ActionRowBuilder().addComponents(
        pairs.map(([label, url]) => new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel(label).setURL(url))
    );

export async function fetchJson(url, ms = 8000) {
    const res = await fetch(url, {
        headers: { "User-Agent": "RustCordBot (+https://rustcord.site)" },
        signal: AbortSignal.timeout(ms)
    });
    if (!res.ok) throw new Error(`${url} returned ${res.status}`);
    return res.json();
}

/** Wraps a fetcher so its result is reused for `ms` milliseconds */
export function cached(fn, ms) {
    let value, at = 0, pending;
    return async () => {
        if (value !== undefined && Date.now() - at < ms) return value;
        pending ??= fn()
            .then(v => { value = v; at = Date.now(); return v; })
            .finally(() => { pending = undefined; });
        return pending;
    };
}

export async function modLog(guild, e) {
    const channel = guild.channels.cache.get(config.channels.modLog);
    if (!channel) return;
    await channel.send({ embeds: [e], allowedMentions: { parse: [] } }).catch(err => log.error("mod log:", err.message));
}

export const isStaff = member =>
    member?.id === config.ownerId ||
    member?.roles?.cache?.has(config.roles.mod) ||
    member?.roles?.cache?.has(config.roles.owner);

export const ts = (date, style = "R") => `<t:${Math.floor(new Date(date).getTime() / 1000)}:${style}>`;

export const clip = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

/** "10m", "2h", "1d 3h" -> milliseconds, or null */
export function parseDuration(text) {
    let total = 0;
    const re = /(\d+)\s*(s|m|h|d|w)/gi;
    let match, any = false;
    while ((match = re.exec(text))) {
        any = true;
        total += Number(match[1]) * { s: 1e3, m: 6e4, h: 36e5, d: 864e5, w: 6048e5 }[match[2].toLowerCase()];
    }
    return any ? total : null;
}

export function formatDuration(ms) {
    const parts = [];
    for (const [unit, size] of [["d", 864e5], ["h", 36e5], ["m", 6e4], ["s", 1e3]]) {
        const n = Math.floor(ms / size);
        if (n) parts.push(`${n}${unit}`);
        ms %= size;
    }
    return parts.slice(0, 2).join(" ") || "0s";
}
