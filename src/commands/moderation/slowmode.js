import { MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from "discord.js";

import { formatDuration, parseDuration } from "../../lib/util.js";

export default {
    data: new SlashCommandBuilder()
        .setName("slowmode")
        .setDescription("Set slowmode in this channel")
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
        .addStringOption(o => o.setName("delay").setDescription("Like 5s, 1m, or 0 to turn it off").setRequired(true)),
    async execute(i) {
        const text = i.options.getString("delay", true).trim();
        const ms = text === "0" ? 0 : parseDuration(text);
        if (ms === null || ms > 6 * 36e5) return i.reply({ content: "Use something like `5s`, `1m` or `0` (6 hours max).", flags: MessageFlags.Ephemeral });
        await i.channel.setRateLimitPerUser(Math.round(ms / 1000), `By ${i.user.tag}`);
        await i.reply(ms ? `🐢 Slowmode is now ${formatDuration(ms)}.` : "Slowmode is off.");
    }
};
