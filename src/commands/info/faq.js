import { SlashCommandBuilder } from "discord.js";

import { FAQ } from "../../data/faq.js";
import { embed } from "../../lib/util.js";

export default {
    data: new SlashCommandBuilder()
        .setName("faq")
        .setDescription("Quick answers to common questions")
        .addStringOption(o =>
            o.setName("topic").setDescription("What do you want to know?").setRequired(true)
                .addChoices(...Object.entries(FAQ).map(([value, { title }]) => ({ name: title, value })))
        )
        .addUserOption(o => o.setName("for").setDescription("Mention someone with the answer")),
    async execute(i) {
        const item = FAQ[i.options.getString("topic", true)];
        const who = i.options.getUser("for");
        await i.reply({
            content: who ? `${who}` : undefined,
            embeds: [embed().setTitle(item.title).setDescription(item.text)],
            allowedMentions: { users: who ? [who.id] : [] }
        });
    }
};
