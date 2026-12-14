import { ChannelType, MessageFlags, SlashCommandBuilder } from "discord.js";

import { config } from "../config.js";
import { embed, isStaff } from "../util.js";

const { channels, roles } = config;

// Forum -> tag that /solved applies
const SOLVED_TAG = { [channels.help]: "Solved", [channels.bugs]: "Fixed" };

export const commands = [
    {
        data: new SlashCommandBuilder().setName("solved").setDescription("Mark your help post as solved and close it"),
        async execute(i) {
            const thread = i.channel;
            const tagName = thread?.isThread() ? SOLVED_TAG[thread.parentId] : undefined;
            if (!tagName) {
                return i.reply({ content: `Use this inside a post in <#${channels.help}> or <#${channels.bugs}>.`, flags: MessageFlags.Ephemeral });
            }
            if (thread.ownerId !== i.user.id && !isStaff(i.member)) {
                return i.reply({ content: "Only the person who opened this post, or a moderator, can close it.", flags: MessageFlags.Ephemeral });
            }

            const tag = thread.parent?.availableTags.find(t => t.name === tagName);
            await i.reply({ embeds: [embed().setDescription(`✅ Marked as **${tagName.toLowerCase()}** by ${i.user}. Post again here to reopen it.`)], allowedMentions: { parse: [] } });
            if (tag && !thread.appliedTags.includes(tag.id)) {
                await thread.setAppliedTags([...thread.appliedTags, tag.id].slice(-5)).catch(() => { });
            }
            await thread.setArchived(true, `Marked ${tagName} by ${i.user.tag}`).catch(() => { });
        }
    },
    {
        data: new SlashCommandBuilder()
            .setName("pings")
            .setDescription("Choose which announcements ping you")
            .addStringOption(o =>
                o.setName("type").setDescription("Which pings").setRequired(true).addChoices(
                    { name: "New RustCord builds", value: roles.updatePings },
                    { name: "Announcements", value: roles.announcementPings }
                )
            ),
        async execute(i) {
            const roleId = i.options.getString("type", true);
            const has = i.member.roles.cache.has(roleId);
            await (has ? i.member.roles.remove(roleId, "/pings") : i.member.roles.add(roleId, "/pings"));
            await i.reply({ content: has ? `You won't be pinged for <@&${roleId}> any more.` : `You'll now be pinged for <@&${roleId}>.`, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
        }
    }
];

// A short checklist on every new help or bug post, so people include what's needed
export async function onThreadCreate(thread, newlyCreated) {
    if (!newlyCreated || thread.type !== ChannelType.PublicThread) return;

    let text;
    if (thread.parentId === channels.help) {
        text = [
            "Thanks for asking! While you wait, it helps to add:",
            "• Your system (Windows, macOS or Linux) and which Discord (Stable, PTB, Canary)",
            "• What you expected, and what happened instead",
            "• A screenshot, or any red errors from the console (**Ctrl+Shift+I** → Console)",
            "• If it started after an update, what `/patchhealth` shows in Discord",
            "",
            "When it's sorted, type `/solved` to close the post."
        ];
    } else if (thread.parentId === channels.bugs) {
        text = [
            "Thanks for the report! Please make sure it has:",
            "• Steps to make it happen again",
            "• Your system and which Discord (Stable, PTB, Canary)",
            "• Which plugins are involved, and any console errors (**Ctrl+Shift+I** → Console)",
            "",
            "A moderator will tag it once it's looked at."
        ];
    } else if (thread.parentId === channels.requests) {
        text = ["Thanks for the idea! Others can react with 👍 to show they want it too."];
    } else return;

    // The starter message arrives slightly after the thread itself
    await new Promise(r => setTimeout(r, 1500));
    await thread.send({ embeds: [embed().setDescription(text.join("\n"))] }).catch(err => console.error("thread checklist:", err.message));
}
