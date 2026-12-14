import { ChannelType, MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from "discord.js";

import { load, save } from "../storage.js";
import { clip, embed, modLog, ts } from "../util.js";

/** @type {Record<string, { by: string, reason: string, at: number }[]>} */
const warnings = load("warnings", {});

const userOpt = o => o.setName("user").setDescription("Member").setRequired(true);

export const commands = [
    {
        data: new SlashCommandBuilder()
            .setName("warn")
            .setDescription("Warn a member. They get a DM and it's logged.")
            .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
            .addUserOption(userOpt)
            .addStringOption(o => o.setName("reason").setDescription("Why").setRequired(true).setMaxLength(500)),
        async execute(i) {
            const user = i.options.getUser("user", true);
            const reason = i.options.getString("reason", true);
            if (user.bot) return i.reply({ content: "Bots can't be warned.", flags: MessageFlags.Ephemeral });

            (warnings[user.id] ??= []).push({ by: i.user.id, reason, at: Date.now() });
            save("warnings", warnings);
            const count = warnings[user.id].length;

            const dm = await user.send({ embeds: [embed().setTitle(`You were warned in ${i.guild.name}`).setDescription(reason)] }).then(() => true, () => false);
            await i.reply({ content: `Warned ${user} (warning ${count}).${dm ? "" : " Their DMs are closed, so they weren't told."}`, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
            await modLog(i.guild, embed().setColor(0xf59e0b).setTitle("Warning")
                .setDescription(`${user} (${user.tag}) warned by ${i.user}\n**Reason:** ${reason}\nThey now have ${count}.`));
        }
    },
    {
        data: new SlashCommandBuilder()
            .setName("warnings")
            .setDescription("List a member's warnings")
            .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
            .addUserOption(userOpt),
        async execute(i) {
            const user = i.options.getUser("user", true);
            const list = warnings[user.id] ?? [];
            const text = list.length
                ? list.map((w, n) => `**${n + 1}.** ${clip(w.reason, 200)}, by <@${w.by}> ${ts(w.at)}`).join("\n")
                : "No warnings.";
            await i.reply({ embeds: [embed().setTitle(`Warnings for ${user.tag}`).setDescription(clip(text, 4000))], flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
        }
    },
    {
        data: new SlashCommandBuilder()
            .setName("clearwarnings")
            .setDescription("Remove all of a member's warnings")
            .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
            .addUserOption(userOpt),
        async execute(i) {
            const user = i.options.getUser("user", true);
            const n = warnings[user.id]?.length ?? 0;
            delete warnings[user.id];
            save("warnings", warnings);
            await i.reply({ content: `Cleared ${n} warning(s) for ${user}.`, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
            if (n) await modLog(i.guild, embed().setTitle("Warnings cleared").setDescription(`${i.user} cleared ${n} warning(s) for ${user} (${user.tag}).`));
        }
    },
    {
        data: new SlashCommandBuilder()
            .setName("purge")
            .setDescription("Delete recent messages in this channel")
            .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
            .addIntegerOption(o => o.setName("amount").setDescription("How many (1-100)").setRequired(true).setMinValue(1).setMaxValue(100))
            .addUserOption(o => o.setName("from").setDescription("Only messages from this member")),
        async execute(i) {
            const amount = i.options.getInteger("amount", true);
            const from = i.options.getUser("from");
            await i.deferReply({ flags: MessageFlags.Ephemeral });

            let messages = await i.channel.messages.fetch({ limit: 100 });
            if (from) messages = messages.filter(m => m.author.id === from.id);
            messages = messages.first(amount);

            // Discord can't bulk delete messages older than 14 days
            const deleted = await i.channel.bulkDelete(messages, true);
            await i.editReply(`Deleted ${deleted.size} message(s).${deleted.size < messages.length ? " Messages older than 14 days were skipped." : ""}`);
            await modLog(i.guild, embed().setTitle("Purge").setDescription(`${i.user} deleted ${deleted.size} message(s) in ${i.channel}${from ? ` from ${from}` : ""}.`));
        }
    },
    {
        data: new SlashCommandBuilder()
            .setName("slowmode")
            .setDescription("Set slowmode for this channel")
            .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
            .addIntegerOption(o => o.setName("seconds").setDescription("0 turns it off, max 21600 (6 hours)").setRequired(true).setMinValue(0).setMaxValue(21600)),
        async execute(i) {
            const seconds = i.options.getInteger("seconds", true);
            if (![ChannelType.GuildText, ChannelType.PublicThread, ChannelType.GuildForum].includes(i.channel.type)) {
                return i.reply({ content: "Slowmode only works in text channels and threads.", flags: MessageFlags.Ephemeral });
            }
            await i.channel.setRateLimitPerUser(seconds, `/slowmode by ${i.user.tag}`);
            await i.reply({ content: seconds ? `Slowmode set to ${seconds}s.` : "Slowmode is off.", flags: MessageFlags.Ephemeral });
            await modLog(i.guild, embed().setTitle("Slowmode").setDescription(`${i.user} set slowmode in ${i.channel} to ${seconds}s.`));
        }
    }
];
