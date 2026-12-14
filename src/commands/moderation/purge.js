import { MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from "discord.js";

import { embed, modLog } from "../../lib/util.js";

export default {
    data: new SlashCommandBuilder()
        .setName("purge")
        .setDescription("Delete recent messages in this channel")
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
        .addIntegerOption(o => o.setName("count").setDescription("How many (1-100)").setRequired(true).setMinValue(1).setMaxValue(100))
        .addUserOption(o => o.setName("from").setDescription("Only messages from this person")),
    async execute(i) {
        await i.deferReply({ flags: MessageFlags.Ephemeral });
        const count = i.options.getInteger("count", true);
        const from = i.options.getUser("from");
        let messages = await i.channel.messages.fetch({ limit: 100 });
        if (from) messages = messages.filter(m => m.author.id === from.id);
        const deleted = await i.channel.bulkDelete([...messages.values()].slice(0, count), true);
        await i.editReply(`🧹 Deleted ${deleted.size} message(s).${deleted.size < count ? " Messages older than 2 weeks can't be bulk-deleted." : ""}`);
        await modLog(i.guild, embed().setTitle("Purge").setDescription(`${deleted.size} message(s) in ${i.channel}${from ? ` from ${from}` : ""}`).setFooter({ text: `By ${i.user.tag}` }));
    }
};
