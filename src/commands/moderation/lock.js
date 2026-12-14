import { MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from "discord.js";

import { embed, modLog } from "../../lib/util.js";

export default {
    data: new SlashCommandBuilder()
        .setName("lock")
        .setDescription("Stop or allow members talking in this channel")
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
        .addBooleanOption(o => o.setName("locked").setDescription("True to lock, false to unlock").setRequired(true))
        .addStringOption(o => o.setName("reason").setDescription("Shown in the channel").setMaxLength(300)),
    async execute(i) {
        const locked = i.options.getBoolean("locked", true);
        const reason = i.options.getString("reason");
        if (!i.channel.permissionOverwrites) return i.reply({ content: "This channel can't be locked.", flags: MessageFlags.Ephemeral });
        await i.channel.permissionOverwrites.edit(i.guild.roles.everyone, { SendMessages: locked ? false : null, SendMessagesInThreads: locked ? false : null }, { reason: `By ${i.user.tag}` });
        await i.reply(locked ? `🔒 This channel is locked${reason ? `: ${reason}` : "."}` : "🔓 This channel is open again.");
        await modLog(i.guild, embed().setTitle(locked ? "Channel locked" : "Channel unlocked").setDescription(`${i.channel}${reason ? `\n**Reason:** ${reason}` : ""}`).setFooter({ text: `By ${i.user.tag}` }));
    }
};
