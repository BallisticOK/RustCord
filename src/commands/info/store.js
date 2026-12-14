import { MessageFlags, SlashCommandBuilder } from "discord.js";

import { config } from "../../config.js";
import { clip, embed, linkButtons } from "../../lib/util.js";
import { getStore } from "../../services/rustcord.js";

export default {
    data: new SlashCommandBuilder()
        .setName("store")
        .setDescription("Search community plugins and themes in the store")
        .addStringOption(o => o.setName("search").setDescription("Name or description").setAutocomplete(true)),
    async autocomplete(i) {
        const q = i.options.getFocused().toLowerCase();
        const { items } = await getStore().catch(() => ({ items: [] }));
        await i.respond(items.filter(x => x.name.toLowerCase().includes(q)).slice(0, 25).map(x => ({ name: clip(`${x.name} (${x.kind})`, 100), value: x.id })));
    },
    async execute(i) {
        const q = (i.options.getString("search") ?? "").toLowerCase();
        const { items } = await getStore();
        const hits = items.filter(x => !q || x.id === q || x.name.toLowerCase().includes(q) || x.description.toLowerCase().includes(q));

        if (!items.length) {
            return i.reply({ embeds: [embed().setTitle("The store is empty for now").setDescription(`Be the first to submit something: ${config.links.store}/submit`)] });
        }
        if (!hits.length) return i.reply({ content: "Nothing in the store matches that.", flags: MessageFlags.Ephemeral });

        const e = embed()
            .setTitle(q ? `Store results for "${clip(q, 40)}"` : "Most installed in the store")
            .setURL(config.links.store)
            .setDescription(hits.slice(0, 8).map(x =>
                `**[${x.name}](${config.links.store}#${x.id})** v${x.version} · ${x.kind} by ${x.author.name} · ${x.installs} installs\n${clip(x.description, 120)}`
            ).join("\n\n"))
            .setFooter({ text: "Install from Settings → RustCord → Store" });
        await i.reply({ embeds: [e], components: [linkButtons(["Open the store", config.links.store], ["Submit yours", `${config.links.store}/submit`])] });
    }
};
