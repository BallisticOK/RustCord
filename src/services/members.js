// The Member role everyone gets, the welcome message, and the join log

import { ActionRowBuilder, ButtonBuilder, ButtonStyle } from "discord.js";

import { config } from "../config.js";
import { createLogger } from "../lib/logger.js";
import { embed, modLog, ts } from "../lib/util.js";

const log = createLogger("members");
let memberRole;

export const getMemberRole = () => memberRole;

export async function ensureMemberRole(guild) {
    await guild.roles.fetch();
    memberRole = guild.roles.cache.find(r => r.name === config.memberRoleName);
    if (memberRole) return memberRole;

    memberRole = await guild.roles.create({
        name: config.memberRoleName,
        colors: { primaryColor: config.memberRoleColor },
        permissions: [],
        mentionable: false,
        position: guild.roles.cache.get(config.roles.contributor)?.position,
        reason: "Role everyone gets for joining"
    });
    log.info(`Created the ${memberRole.name} role`);
    return memberRole;
}

/** Gives the member role to anyone who joined while the bot was offline */
export async function backfillMemberRole(guild) {
    const members = await guild.members.fetch();
    const missing = members.filter(m => !m.user.bot && !m.pending && !m.roles.cache.has(memberRole.id));
    for (const m of missing.values()) {
        await m.roles.add(memberRole, "Member role backfill").catch(err => log.error(`backfill ${m.id}:`, err.message));
    }
    if (missing.size) log.info(`Gave ${missing.size} member(s) the ${memberRole.name} role`);
}

export async function welcome(member) {
    if (member.user.bot) return;
    if (memberRole) await member.roles.add(memberRole, "Joined the server").catch(err => log.error("member role:", err.message));

    const { channels, links, emoji, roles } = config;
    const general = member.guild.channels.cache.get(channels.general);
    if (!general) return;

    const buttons = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`pings:${roles.updatePings}`).setLabel("Ping me for new builds").setEmoji("🚀").setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setLabel("Download").setStyle(ButtonStyle.Link).setURL(links.download)
    );

    await general.send({
        content: `${member}`,
        embeds: [
            embed()
                .setTitle(`${emoji.rustcord} Welcome to RustCord!`)
                .setThumbnail(member.user.displayAvatarURL({ size: 128 }))
                .setDescription([
                    `Hey ${member}, glad you're here! You're member **#${member.guild.memberCount}**.`,
                    "",
                    `📜 Have a quick read of <#${channels.rules}>`,
                    `📥 Get RustCord at ${links.download}`,
                    `❓ Stuck? Open a post in <#${channels.help}>`,
                    `🧩 Made a plugin or theme? Put it in the store: ${links.store}/submit`
                ].join("\n"))
        ],
        components: [buttons],
        allowedMentions: { users: [member.id] }
    }).catch(err => log.error("welcome:", err.message));
}

export function logJoin(member) {
    const age = Date.now() - member.user.createdTimestamp;
    const isNew = age < config.newAccountDays * 864e5;
    return modLog(member.guild, embed()
        .setColor(isNew ? 0xf59e0b : 0x22c55e)
        .setAuthor({ name: `${member.user.tag} joined`, iconURL: member.user.displayAvatarURL() })
        .setDescription(`${member} · account made ${ts(member.user.createdAt)}${isNew ? "\n⚠️ **New account**" : ""}`)
        .setFooter({ text: `ID ${member.id} · member #${member.guild.memberCount}` }));
}
