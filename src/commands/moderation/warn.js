import { MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from "discord.js";

import { addWarning } from "../../services/warnings.js";
import { embed, modLog } from "../../lib/util.js";

export default {
    data: new SlashCommandBuilder()
        .setName("warn")
        .setDescription("Warn a member (they get a DM)")
        .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
        .addUserOption(o => o.setName("user").setDescription("Who").setRequired(true))
        .addStringOption(o => o.setName("reason").setDescription("Why").setRequired(true).setMaxLength(500)),
    async execute(i) {
        const user = i.options.getUser("user", true);
        const reason = i.options.getString("reason", true);
        if (user.bot) return i.reply({ content: "Bots can't be warned.", flags: MessageFlags.Ephemeral });
        const count = addWarning(user.id, { by: i.user.id, reason, at: Date.now() });
        const dm = await user.send({ embeds: [embed().setTitle(`You got a warning in ${i.guild.name}`).setDescription(reason).setFooter({ text: `Warning ${count}` })] }).then(() => true, () => false);
        await i.reply({ content: `⚠️ Warned ${user} (warning ${count}).${dm ? "" : " Their DMs are closed, so they weren't told."}`, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
        await modLog(i.guild, embed().setColor(0xf59e0b).setTitle("Warning").setDescription(`${user} (${user.id})\n**Reason:** ${reason}`).setFooter({ text: `By ${i.user.tag} · warning ${count}` }));
    }
};
