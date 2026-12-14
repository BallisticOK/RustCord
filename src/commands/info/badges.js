import { SlashCommandBuilder } from "discord.js";

import { config } from "../../config.js";
import { embed } from "../../lib/util.js";
import { getBadges } from "../../services/rustcord.js";

export default {
    data: new SlashCommandBuilder()
        .setName("badges")
        .setDescription("Show someone's RustCord badges")
        .addUserOption(o => o.setName("user").setDescription("Who? Leave empty for yourself")),
    async execute(i) {
        const user = i.options.getUser("user") ?? i.user;
        const badges = await getBadges();
        const list = [];
        if (user.id === config.ownerId) list.push("**RustCord Contributor** (made RustCord)");
        if (badges.rustcord?.includes(user.id)) list.push("**RustCord User**");
        if (badges.vencord?.includes(user.id)) list.push("**Switched from Vencord**");
        for (const b of badges.custom ?? []) if (b.users.includes(user.id)) list.push(`**${b.label}**`);
        const e = embed()
            .setAuthor({ name: user.username, iconURL: user.displayAvatarURL() })
            .setDescription(list.length
                ? list.map(b => `${config.emoji.badge} ${b}`).join("\n")
                : "No RustCord badges yet. Sign in to Cloud in **Settings → RustCord → Cloud** to get the RustCord User badge.");
        await i.reply({ embeds: [e], allowedMentions: { parse: [] } });
    }
};
