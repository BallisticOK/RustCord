import { MessageFlags, SlashCommandBuilder } from "discord.js";

import { clip, formatDuration, parseDuration, ts } from "../../lib/util.js";
import { addReminder } from "../../services/reminders.js";

export default {
    data: new SlashCommandBuilder()
        .setName("remindme")
        .setDescription("Get a ping here later")
        .addStringOption(o => o.setName("in").setDescription("When, like 30m, 2h or 1d 6h").setRequired(true))
        .addStringOption(o => o.setName("about").setDescription("What to remind you about").setRequired(true).setMaxLength(300)),
    cooldown: 5,
    async execute(i) {
        const ms = parseDuration(i.options.getString("in", true));
        if (!ms || ms < 60_000 || ms > 30 * 864e5) {
            return i.reply({ content: "Pick a time between 1 minute and 30 days, like `45m` or `2d`.", flags: MessageFlags.Ephemeral });
        }
        const at = Date.now() + ms;
        const text = clip(i.options.getString("about", true), 300);
        const ok = addReminder({ userId: i.user.id, channelId: i.channelId, at, text });
        if (!ok) return i.reply({ content: "You already have 10 reminders waiting. Let some go off first.", flags: MessageFlags.Ephemeral });
        await i.reply({ content: `⏰ Got it. I'll remind you ${ts(at)} (in ${formatDuration(ms)}).`, flags: MessageFlags.Ephemeral });
    }
};
