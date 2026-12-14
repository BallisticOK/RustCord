import { ChannelType, MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from "discord.js";

import { embed, modLog } from "../../lib/util.js";

export default {
    data: new SlashCommandBuilder()
        .setName("say")
        .setDescription("Post a message as the bot")
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
        .addStringOption(o => o.setName("text").setDescription("What to say (\\n for new lines)").setRequired(true).setMaxLength(1900))
        .addChannelOption(o => o.setName("channel").setDescription("Where (default: here)").addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement))
        .addBooleanOption(o => o.setName("as_embed").setDescription("Put it in a purple box")),
    async execute(i) {
        const channel = i.options.getChannel("channel") ?? i.channel;
        const text = i.options.getString("text", true).replaceAll("\\n", "\n");
        const msg = i.options.getBoolean("as_embed")
            ? { embeds: [embed().setDescription(text)] }
            : { content: text, allowedMentions: { parse: [] } };
        await channel.send(msg);
        await i.reply({ content: `Posted in ${channel}.`, flags: MessageFlags.Ephemeral });
        await modLog(i.guild, embed().setTitle("/say").setDescription(`${i.user} posted in ${channel}`));
    }
};
