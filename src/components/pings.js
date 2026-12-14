// "pings:<roleId>" buttons toggle one of the ping roles

import { MessageFlags } from "discord.js";

import { config } from "../config.js";

const ALLOWED = [config.roles.updatePings, config.roles.announcementPings];

export default {
    prefix: "pings",
    async execute(interaction, [roleId]) {
        if (!ALLOWED.includes(roleId)) return;
        const has = interaction.member.roles.cache.has(roleId);
        await (has ? interaction.member.roles.remove(roleId, "Ping button") : interaction.member.roles.add(roleId, "Ping button"));
        await interaction.reply({
            content: has ? `Okay, no more <@&${roleId}> pings.` : `You'll now get <@&${roleId}> pings. Press it again to stop.`,
            flags: MessageFlags.Ephemeral,
            allowedMentions: { parse: [] }
        });
    }
};
