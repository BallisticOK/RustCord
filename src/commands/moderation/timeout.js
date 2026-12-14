import { MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from "discord.js";

import { embed, formatDuration, modLog, parseDuration } from "../../lib/util.js";

export default {
    data: new SlashCommandBuilder()
        .setName("timeout")
        .setDescription("Time a member out, or lift a timeout")
        .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
        .addUserOption(o => o.setName("user").setDescription("Who").setRequired(true))
        .addStringOption(o => o.setName("for").setDescription("How long, like 10m or 1d. Use 0 to lift it").setRequired(true))
        .addStringOption(o => o.setName("reason").setDescription("Why").setMaxLength(400)),
    async execute(i) {
        const member = i.options.getMember("user");
        const text = i.options.getString("for", true).trim();
        const reason = i.options.getString("reason") ?? "No reason given";
        if (!member) return i.reply({ content: "They're not in the server.", flags: MessageFlags.Ephemeral });
        if (!member.moderatable) return i.reply({ content: "I can't time them out (their role is higher than mine, or they're the owner).", flags: MessageFlags.Ephemeral });

        const ms = text === "0" ? 0 : parseDuration(text);
        if (ms === null || ms > 28 * 864e5) return i.reply({ content: "Use something like `10m`, `2h` or `3d` (28 days max), or `0` to lift it.", flags: MessageFlags.Ephemeral });

        await member.timeout(ms || null, `${i.user.tag}: ${reason}`);
        const what = ms ? `timed out for ${formatDuration(ms)}` : "timeout lifted";
        await i.reply({ content: `🔇 ${member} ${what}.`, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
        await modLog(i.guild, embed().setColor(ms ? 0xef4444 : 0x22c55e).setTitle(ms ? "Timeout" : "Timeout lifted").setDescription(`${member} (${member.id})${ms ? ` for **${formatDuration(ms)}**` : ""}\n**Reason:** ${reason}`).setFooter({ text: `By ${i.user.tag}` }));
    }
};
