import { Events } from "discord.js";

import { config } from "../config.js";
import { registerCommands } from "../handlers/commands.js";
import { createLogger } from "../lib/logger.js";
import { backfillMemberRole, ensureMemberRole } from "../services/members.js";
import { startPresence } from "../services/presence.js";
import { startReminders } from "../services/reminders.js";

const log = createLogger("ready");

export default {
    name: Events.ClientReady,
    once: true,
    async execute(client) {
        log.info(`Logged in as ${client.user.tag}${client.withMembers ? "" : " (no Server Members Intent: auto roles and welcomes are off)"}`);
        startPresence(client);
        startReminders(client);

        const guild = await client.guilds.fetch(config.guildId).catch(() => null);
        if (!guild) return log.error(`The bot isn't in the server ${config.guildId}`);

        await registerCommands(client);
        await ensureMemberRole(guild).catch(err => log.error("member role:", err.message));
        if (client.withMembers) await backfillMemberRole(guild).catch(err => log.error("backfill:", err.message));
    }
};
