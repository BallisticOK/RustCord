import { SlashCommandBuilder } from "discord.js";

import { config } from "../../config.js";
import { embed } from "../../lib/util.js";
import { getBadges, getStats, getStore } from "../../services/rustcord.js";

export default {
    data: new SlashCommandBuilder().setName("stats").setDescription("How many people use RustCord, and the most popular plugins"),
    cooldown: 10,
    async execute(i) {
        await i.deferReply();
        const [stats, badges, store] = await Promise.all([
            getStats(),
            getBadges().catch(() => ({ rustcord: [] })),
            getStore().catch(() => ({ items: [] }))
        ]);
        const top = stats.plugins.slice(0, 10).map((p, n) => `\`${String(n + 1).padStart(2)}\` **${p.name}** · ${p.users}`).join("\n") || "No data yet";
        const e = embed()
            .setTitle("RustCord stats")
            .setURL(`${config.links.site}/stats`)
            .addFields(
                { name: "Active installs", value: `${stats.activeInstalls}`, inline: true },
                { name: "Showing the badge", value: `${badges.rustcord?.length ?? 0}`, inline: true },
                { name: "In the store", value: `${store.items.length}`, inline: true },
                { name: "Top plugins", value: top }
            )
            .setFooter({ text: `Opt-in and anonymous · last ${stats.windowDays} days` });
        await i.editReply({ embeds: [e] });
    }
};
