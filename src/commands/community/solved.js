import { ChannelType, MessageFlags, SlashCommandBuilder } from "discord.js";

import { config } from "../../config.js";
import { isStaff } from "../../lib/util.js";

const FORUMS = [config.channels.help, config.channels.bugs, config.channels.requests];

export default {
    data: new SlashCommandBuilder().setName("solved").setDescription("Mark this help post as solved and close it"),
    async execute(i) {
        const t = i.channel;
        if (t?.type !== ChannelType.PublicThread || !FORUMS.includes(t.parentId)) {
            return i.reply({ content: "Use this inside a post in #help, #bug-reports or #plugin-requests.", flags: MessageFlags.Ephemeral });
        }
        if (t.ownerId !== i.user.id && !isStaff(i.member)) {
            return i.reply({ content: "Only the person who opened the post (or a mod) can close it.", flags: MessageFlags.Ephemeral });
        }
        const solvedTag = t.parent?.availableTags.find(tag => /solved|done|fixed/i.test(tag.name));
        await i.reply("✅ Marked as solved. Thanks for helping out! This post is now closed; open a new one if it comes back.");
        if (solvedTag) await t.setAppliedTags([...new Set([...t.appliedTags, solvedTag.id])].slice(0, 5)).catch(() => { });
        await t.setLocked(true, `Solved by ${i.user.tag}`).catch(() => { });
        await t.setArchived(true, `Solved by ${i.user.tag}`).catch(() => { });
    }
};
