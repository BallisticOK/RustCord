// Rotates the bot's status between a few lines, some with live numbers

import { ActivityType, PresenceUpdateStatus } from "discord.js";

import { config } from "../config.js";
import { createLogger } from "../lib/logger.js";
import { getStats, getStore, userPlugins } from "./rustcord.js";

const log = createLogger("presence");

const lines = [
    async () => ({ type: ActivityType.Watching, name: "rustcord.site" }),
    async () => ({ type: ActivityType.Playing, name: `with ${(await userPlugins()).length} plugins` }),
    async client => {
        const guild = client.guilds.cache.get(config.guildId);
        return guild && { type: ActivityType.Watching, name: `${guild.memberCount} members` };
    },
    async () => ({ type: ActivityType.Listening, name: "/help" }),
    async () => {
        const { activeInstalls } = await getStats();
        return activeInstalls > 0 && { type: ActivityType.Watching, name: `${activeInstalls} RustCord installs` };
    },
    async () => {
        const { items } = await getStore();
        return items.length > 0 && { type: ActivityType.Playing, name: `in the store: ${items.length} plugins & themes` };
    },
    async () => ({ type: ActivityType.Custom, name: "status", state: "Making Discord cuter ✨" })
];

let index = 0;
let timer;

async function next(client) {
    for (let tries = 0; tries < lines.length; tries++) {
        const line = lines[index++ % lines.length];
        const activity = await line(client).catch(() => null);
        if (!activity) continue;
        client.user.setPresence({ status: PresenceUpdateStatus.Online, activities: [activity] });
        return;
    }
}

export function startPresence(client) {
    clearInterval(timer);
    next(client).catch(err => log.warn(err.message));
    timer = setInterval(() => next(client).catch(err => log.warn(err.message)), config.presenceInterval);
}
