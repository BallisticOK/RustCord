import { ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags, SlashCommandBuilder } from "discord.js";

import { config } from "../../config.js";

export default {
    data: new SlashCommandBuilder().setName("pings").setDescription("Choose which RustCord pings you get"),
    async execute(i) {
        const has = id => i.member.roles.cache.has(id);
        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId(`pings:${config.roles.updatePings}`).setLabel(has(config.roles.updatePings) ? "Stop update pings" : "Ping me for new builds").setStyle(has(config.roles.updatePings) ? ButtonStyle.Secondary : ButtonStyle.Primary).setEmoji("🔔"),
            new ButtonBuilder().setCustomId(`pings:${config.roles.announcementPings}`).setLabel(has(config.roles.announcementPings) ? "Stop announcement pings" : "Ping me for announcements").setStyle(has(config.roles.announcementPings) ? ButtonStyle.Secondary : ButtonStyle.Primary).setEmoji("📣")
        );
        await i.reply({ content: "Pick what you want to hear about:", components: [row], flags: MessageFlags.Ephemeral });
    }
};
