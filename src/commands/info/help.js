import { MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from "discord.js";

import { config } from "../../config.js";
import { commands } from "../../handlers/commands.js";
import { embed, linkButtons } from "../../lib/util.js";

const TITLES = { info: "📖 Info", community: "💬 Community", moderation: "🛡️ Staff" };

export default {
    data: new SlashCommandBuilder().setName("help").setDescription("Everything this bot can do, and useful links"),
    async execute(i) {
        const canModerate = i.memberPermissions?.has(PermissionFlagsBits.ModerateMembers);
        const e = embed().setTitle(`${config.emoji.rustcord} RustCord bot`);
        for (const [category, title] of Object.entries(TITLES)) {
            if (category === "moderation" && !canModerate) continue;
            const list = commands.filter(c => c.category === category).map(c => `\`/${c.data.name}\` ${c.data.description}`);
            if (list.length) e.addFields({ name: title, value: list.join("\n") });
        }
        e.setFooter({ text: `Stuck? Open a post in #help` });
        await i.reply({
            embeds: [e],
            components: [linkButtons(["Website", config.links.site], ["Store", config.links.store], ["Docs", config.links.docs], ["GitHub", config.links.github])],
            flags: MessageFlags.Ephemeral
        });
    }
};
