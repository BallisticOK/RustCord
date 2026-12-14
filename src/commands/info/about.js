import { readFileSync } from "node:fs";

import { SlashCommandBuilder, version as djsVersion } from "discord.js";

import { config } from "../../config.js";
import { commands } from "../../handlers/commands.js";
import { embed, formatDuration, linkButtons } from "../../lib/util.js";

const pkg = JSON.parse(readFileSync(new URL("../../../package.json", import.meta.url), "utf8"));

export default {
    data: new SlashCommandBuilder().setName("about").setDescription("About this bot"),
    async execute(i) {
        const e = embed()
            .setTitle(`${config.emoji.rustcord} RustCord bot v${pkg.version}`)
            .setDescription("Looks after the RustCord server: welcomes people, answers questions and helps the mods.")
            .addFields(
                { name: "Up for", value: formatDuration(process.uptime() * 1000), inline: true },
                { name: "Commands", value: `${commands.size}`, inline: true },
                { name: "Running on", value: `Node ${process.versions.node} · discord.js ${djsVersion}`, inline: true }
            );
        await i.reply({ embeds: [e], components: [linkButtons(["Source code", `${config.links.github}/tree/bot`])] });
    }
};
