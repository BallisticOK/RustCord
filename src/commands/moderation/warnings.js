import { MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from "discord.js";

import { clearWarnings, getWarnings } from "../../services/warnings.js";
import { clip, embed, modLog, ts } from "../../lib/util.js";

export default {
    data: new SlashCommandBuilder()
        .setName("warnings")
        .setDescription("See or clear a member's warnings")
        .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
        .addSubcommand(s => s.setName("list").setDescription("List warnings").addUserOption(o => o.setName("user").setDescription("Who").setRequired(true)))
        .addSubcommand(s => s.setName("clear").setDescription("Remove all warnings").addUserOption(o => o.setName("user").setDescription("Who").setRequired(true))),
    async execute(i) {
        const user = i.options.getUser("user", true);
        if (i.options.getSubcommand() === "clear") {
            const n = clearWarnings(user.id);
            await modLog(i.guild, embed().setTitle("Warnings cleared").setDescription(`${user} (${n} removed)`).setFooter({ text: `By ${i.user.tag}` }));
            return i.reply({ content: `Cleared ${n} warning(s) for ${user}.`, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
        }
        const list = getWarnings(user.id);
        const e = embed()
            .setAuthor({ name: user.tag, iconURL: user.displayAvatarURL() })
            .setDescription(list.length
                ? list.slice(-15).map((w, n) => `**${n + 1}.** ${clip(w.reason, 200)}\n<@${w.by}> · ${ts(w.at)}`).join("\n\n")
                : "No warnings. 🌸");
        await i.reply({ embeds: [e], flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
    }
};
