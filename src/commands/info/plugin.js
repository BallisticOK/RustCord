import { MessageFlags, SlashCommandBuilder } from "discord.js";

import { config } from "../../config.js";
import { clip, embed } from "../../lib/util.js";
import { userPlugins } from "../../services/rustcord.js";

export default {
    data: new SlashCommandBuilder()
        .setName("plugin")
        .setDescription("Look up a built-in RustCord plugin")
        .addStringOption(o => o.setName("name").setDescription("Plugin name").setRequired(true).setAutocomplete(true)),
    async autocomplete(i) {
        const q = i.options.getFocused().toLowerCase();
        const hits = (await userPlugins().catch(() => []))
            .filter(p => p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q))
            .sort((a, b) => Number(!a.name.toLowerCase().startsWith(q)) - Number(!b.name.toLowerCase().startsWith(q)))
            .slice(0, 25);
        await i.respond(hits.map(p => ({ name: clip(`${p.name} · ${p.description}`, 100), value: p.name })));
    },
    async execute(i) {
        const name = i.options.getString("name", true);
        const p = (await userPlugins()).find(p => p.name.toLowerCase() === name.toLowerCase());
        if (!p) return i.reply({ content: `No plugin called **${clip(name, 80)}**. Browse them all at ${config.links.plugins}`, flags: MessageFlags.Ephemeral });
        const notes = [p.enabledByDefault && "on by default", p.hasCommands && "has slash commands", p.target && `${p.target} only`].filter(Boolean);
        const e = embed()
            .setTitle(p.name)
            .setURL(`${config.links.plugins}/${encodeURIComponent(p.name)}`)
            .setDescription(p.description)
            .addFields({ name: "By", value: clip(p.authors.map(a => a.name).join(", ") || "Unknown", 1024), inline: true });
        if (notes.length) e.addFields({ name: "Notes", value: notes.join(" · "), inline: true });
        e.setFooter({ text: "Turn it on in Settings → RustCord → Plugins" });
        await i.reply({ embeds: [e] });
    }
};
