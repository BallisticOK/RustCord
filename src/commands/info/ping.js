import { MessageFlags, SlashCommandBuilder } from "discord.js";

export default {
    data: new SlashCommandBuilder().setName("ping").setDescription("Check that the bot is awake"),
    async execute(i) {
        const sent = Date.now();
        await i.reply({ content: "Pong…", flags: MessageFlags.Ephemeral });
        await i.editReply(`🏓 Pong! Round trip ${Date.now() - sent} ms · gateway ${Math.round(i.client.ws.ping)} ms`);
    }
};
