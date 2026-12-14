import { SlashCommandBuilder } from "discord.js";

import { config } from "../../config.js";
import { embed, ts } from "../../lib/util.js";
import { getBadges } from "../../services/rustcord.js";

export default {
    data: new SlashCommandBuilder()
        .setName("userinfo")
        .setDescription("About a member")
        .addUserOption(o => o.setName("user").setDescription("Who? Leave empty for yourself")),
    async execute(i) {
        const user = i.options.getUser("user") ?? i.user;
        const member = await i.guild.members.fetch(user.id).catch(() => null);
        const badges = await getBadges().catch(() => ({}));
        const rustcord = badges.rustcord?.includes(user.id) ? "Yes, shows the RustCord badge" : "Not signed in to Cloud";
        const roles = member?.roles.cache.filter(r => r.id !== i.guild.id).sort((a, b) => b.position - a.position).map(r => `${r}`).slice(0, 15).join(" ");

        const e = embed()
            .setAuthor({ name: user.tag, iconURL: user.displayAvatarURL() })
            .setThumbnail(user.displayAvatarURL({ size: 256 }))
            .addFields(
                { name: "Account made", value: ts(user.createdAt, "D"), inline: true },
                { name: "Joined", value: member?.joinedAt ? ts(member.joinedAt, "D") : "Not in the server", inline: true },
                { name: "RustCord", value: user.id === config.ownerId ? "Made RustCord 💜" : rustcord, inline: true }
            )
            .setFooter({ text: `ID ${user.id}` });
        if (roles) e.addFields({ name: "Roles", value: roles });
        await i.reply({ embeds: [e], allowedMentions: { parse: [] } });
    }
};
