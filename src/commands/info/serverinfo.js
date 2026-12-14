import { ChannelType, SlashCommandBuilder } from "discord.js";

import { embed, ts } from "../../lib/util.js";

export default {
    data: new SlashCommandBuilder().setName("serverinfo").setDescription("About this server"),
    async execute(i) {
        const g = i.guild;
        const channels = g.channels.cache;
        const count = type => channels.filter(c => c.type === type).size;
        const e = embed()
            .setTitle(g.name)
            .setThumbnail(g.iconURL({ size: 256 }))
            .addFields(
                { name: "Members", value: `${g.memberCount}`, inline: true },
                { name: "Boosts", value: `${g.premiumSubscriptionCount ?? 0} (level ${g.premiumTier})`, inline: true },
                { name: "Made", value: ts(g.createdAt, "D"), inline: true },
                { name: "Channels", value: `${count(ChannelType.GuildText)} text · ${count(ChannelType.GuildForum)} forums · ${count(ChannelType.GuildVoice)} voice`, inline: true },
                { name: "Roles", value: `${g.roles.cache.size - 1}`, inline: true },
                { name: "Owner", value: `<@${g.ownerId}>`, inline: true }
            );
        await i.reply({ embeds: [e], allowedMentions: { parse: [] } });
    }
};
