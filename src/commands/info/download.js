import { SlashCommandBuilder } from "discord.js";

import { config } from "../../config.js";
import { embed, linkButtons } from "../../lib/util.js";

export default {
    data: new SlashCommandBuilder().setName("download").setDescription("Get the RustCord installer"),
    async execute(i) {
        const e = embed()
            .setTitle("Download RustCord")
            .setDescription("Windows, macOS and Linux. Open the installer, pick your Discord, press **Install**.\nUsing Vencord? Press **Swap for RustCord** and your setup comes with you.");
        await i.reply({ embeds: [e], components: [linkButtons(["Download", config.links.download], ["All releases", `${config.links.github}/releases`])] });
    }
};
