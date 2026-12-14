import { ActivityType, Client, Events, GatewayIntentBits, MessageFlags } from "discord.js";

import * as community from "./commands/community.js";
import * as info from "./commands/info.js";
import * as moderation from "./commands/moderation.js";
import { config } from "./config.js";
import { embed, modLog, ts } from "./util.js";

const token = process.env.DISCORD_TOKEN;
if (!token) {
    // Wait instead of exiting, so Docker doesn't restart the container over and over
    console.error("DISCORD_TOKEN is not set. Put the bot token in the stack's .env file and redeploy.");
    setInterval(() => { }, 1 << 30);
    await new Promise(() => { });
}

const commands = new Map([...info.commands, ...community.commands, ...moderation.commands].map(c => [c.data.name, c]));

// Accounts younger than this get flagged in the join log
const NEW_ACCOUNT_MS = 7 * 24 * 60 * 60_000;

let memberRole;

async function ensureMemberRole(guild) {
    await guild.roles.fetch();
    memberRole = guild.roles.cache.find(r => r.name === config.memberRoleName);
    if (memberRole) return;

    const below = guild.roles.cache.get(config.roles.contributor);
    memberRole = await guild.roles.create({
        name: config.memberRoleName,
        color: 0xc4b5fd,
        permissions: [],
        mentionable: false,
        position: below?.position,
        reason: "Role everyone gets for joining"
    });
    console.log(`Created the ${memberRole.name} role`);
}

// Give the member role to anyone who joined while the bot was offline
async function backfillMemberRole(guild) {
    const members = await guild.members.fetch();
    const missing = members.filter(m => !m.user.bot && !m.pending && !m.roles.cache.has(memberRole.id));
    for (const m of missing.values()) {
        await m.roles.add(memberRole, "Member role backfill").catch(err => console.error(`backfill ${m.id}:`, err.message));
    }
    if (missing.size) console.log(`Gave ${missing.size} existing member(s) the ${memberRole.name} role`);
}

async function welcome(member) {
    if (member.user.bot || !memberRole) return;
    await member.roles.add(memberRole, "Joined the server").catch(err => console.error("member role:", err.message));

    const { channels, links, emoji } = config;
    const general = member.guild.channels.cache.get(channels.general);
    await general?.send({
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
                    `🧩 Made a plugin or theme? Show it in <#${channels.pluginShowcase}>`
                ].join("\n"))
        ],
        allowedMentions: { users: [member.id] }
    }).catch(err => console.error("welcome:", err.message));
}

function joinLog(member) {
    const age = Date.now() - member.user.createdTimestamp;
    const e = embed()
        .setColor(age < NEW_ACCOUNT_MS ? 0xf59e0b : 0x22c55e)
        .setAuthor({ name: `${member.user.tag} joined`, iconURL: member.user.displayAvatarURL() })
        .setDescription(`${member} · account made ${ts(member.user.createdAt)}${age < NEW_ACCOUNT_MS ? "\n⚠️ **New account**" : ""}`)
        .setFooter({ text: `ID ${member.id}` });
    return modLog(member.guild, e);
}

function createClient(withMembers) {
    const intents = [GatewayIntentBits.Guilds, GatewayIntentBits.GuildModeration];
    if (withMembers) intents.push(GatewayIntentBits.GuildMembers);
    const client = new Client({ intents });

    client.once(Events.ClientReady, async c => {
        console.log(`Logged in as ${c.user.tag}${withMembers ? "" : " (no Server Members Intent: auto roles and welcomes are off)"}`);
        c.user.setPresence({ activities: [{ type: ActivityType.Watching, name: "rustcord.site" }] });

        const guild = await c.guilds.fetch(config.guildId).catch(() => null);
        if (!guild) return console.error(`The bot isn't in guild ${config.guildId}`);

        await guild.commands.set([...commands.values()].map(cmd => cmd.data.toJSON()));
        console.log(`Registered ${commands.size} slash commands`);

        await ensureMemberRole(guild).catch(err => console.error("member role:", err.message));
        if (withMembers && memberRole) await backfillMemberRole(guild).catch(err => console.error("backfill:", err.message));
    });

    client.on(Events.GuildMemberAdd, async member => {
        if (member.guild.id !== config.guildId) return;
        await joinLog(member);
        // Members who still have to finish onboarding/rules get welcomed once they do
        if (!member.pending) await welcome(member);
    });

    client.on(Events.GuildMemberUpdate, async (before, after) => {
        if (after.guild.id === config.guildId && before.pending && !after.pending) await welcome(after);
    });

    client.on(Events.GuildMemberRemove, member => {
        if (member.guild.id !== config.guildId) return;
        const roles = member.roles?.cache.filter(r => r.id !== member.guild.id && r.id !== memberRole?.id).map(r => r.name).join(", ");
        return modLog(member.guild, embed()
            .setColor(0x64748b)
            .setAuthor({ name: `${member.user.tag} left`, iconURL: member.user.displayAvatarURL() })
            .setDescription(`${member}${member.joinedAt ? ` · joined ${ts(member.joinedAt)}` : ""}${roles ? `\nRoles: ${roles}` : ""}`)
            .setFooter({ text: `ID ${member.id}` }));
    });

    client.on(Events.GuildBanAdd, ban => modLog(ban.guild, embed()
        .setColor(0xef4444)
        .setAuthor({ name: `${ban.user.tag} was banned`, iconURL: ban.user.displayAvatarURL() })
        .setDescription(`${ban.user}${ban.reason ? `\n**Reason:** ${ban.reason}` : ""}`)
        .setFooter({ text: `ID ${ban.user.id}` })));

    client.on(Events.ThreadCreate, community.onThreadCreate);

    client.on(Events.InteractionCreate, async i => {
        const cmd = commands.get(i.commandName);
        if (!cmd || !i.inGuild()) return;
        try {
            if (i.isAutocomplete()) await cmd.autocomplete?.(i);
            else if (i.isChatInputCommand()) await cmd.execute(i);
        } catch (err) {
            console.error(`/${i.commandName}:`, err);
            if (!i.isRepliable()) return;
            const reply = { content: "Something went wrong running that. Try again in a bit.", flags: MessageFlags.Ephemeral };
            await (i.deferred || i.replied ? i.editReply(reply) : i.reply(reply)).catch(() => { });
        }
    });

    client.on(Events.Error, err => console.error("client error:", err));
    return client;
}

let client = createClient(true);
try {
    await client.login(token);
} catch (err) {
    if (!/disallowed intents/i.test(String(err?.message))) throw err;
    console.warn("Server Members Intent is off in the Developer Portal. Starting without auto roles and welcome messages.");
    await client.destroy();
    client = createClient(false);
    await client.login(token);
}

for (const sig of ["SIGINT", "SIGTERM"]) {
    process.on(sig, async () => {
        await client.destroy();
        process.exit(0);
    });
}
