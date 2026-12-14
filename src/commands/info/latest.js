import { SlashCommandBuilder } from "discord.js";

import { config } from "../../config.js";
import { embed, linkButtons, ts } from "../../lib/util.js";
import { getReleases } from "../../services/rustcord.js";

export default {
    data: new SlashCommandBuilder().setName("latest").setDescription("The newest RustCord and installer builds"),
    cooldown: 10,
    async execute(i) {
        await i.deferReply();
        const { client, installer } = await getReleases();
        const e = embed()
            .setTitle("Latest builds")
            .addFields(
                { name: "RustCord", value: `[${client.name}](${client.html_url})\n${ts(client.published_at || client.created_at)}`, inline: true },
                { name: "Installer", value: `[${installer.name}](${installer.html_url})\n${ts(installer.published_at)}`, inline: true }
            )
            .setFooter({ text: "RustCord updates itself; the installer only matters for new installs" });
        await i.editReply({ embeds: [e], components: [linkButtons(["Download", config.links.download])] });
    }
};
