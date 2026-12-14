import { ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags, SlashCommandBuilder } from "discord.js";

import { config } from "../config.js";
import { cached, clip, embed, fetchJson, ts } from "../util.js";

const { links, channels } = config;

const linkButtons = (...pairs) =>
    new ActionRowBuilder().addComponents(
        pairs.map(([label, url]) => new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel(label).setURL(url))
    );

const FAQ = {
    install: {
        title: "How do I install RustCord?",
        text: `Download the installer from ${links.download}, open it, pick your Discord and press **Install**. Restart Discord and you're done.\n\nOn macOS, right-click the app and choose **Open** the first time.`
    },
    vencord: {
        title: "I already use Vencord",
        text: "The installer spots Vencord and the button turns into **Swap for RustCord**. Your plugins, their settings, Quick CSS and themes come across the first time RustCord starts. Vencord's files are left alone as a backup."
    },
    update: {
        title: "How do I update?",
        text: "RustCord updates itself. To check now, open **Settings → RustCord → Updater** and press **Check for updates**. If Discord itself updated and RustCord vanished, run the installer again."
    },
    uninstall: {
        title: "How do I uninstall?",
        text: "Open the installer, pick your Discord and press **Uninstall**. Your RustCord settings stay in the RustCord folder in case you come back."
    },
    broken: {
        title: "Something broke after a Discord update",
        text: `Discord updates often break a plugin or two. Run \`/patchhealth\` in Discord to see what failed, or use its **Find the broken plugin** button. Then post in <#${channels.help}> with what you found.`
    },
    plugins: {
        title: "How do I make my own plugin?",
        text: `Turn on **Plugin Dev Mode** in the Plugins tab, press **Open plugins folder**, and drop a \`YourPlugin.plugin.js\` file in it. The guide is at ${links.docs}. Show it off in <#${channels.pluginShowcase}>.`
    },
    themes: {
        title: "How do I add a theme?",
        text: "Open **Settings → RustCord → Themes**, press **Open themes folder** and put the `.css` file in it, or paste a theme link into the Online Themes box."
    },
    cloud: {
        title: "What is RustCord Cloud?",
        text: `Cloud keeps your settings, a full backup and your message drafts in sync across computers. Sign in with Discord in **Settings → RustCord → Cloud**. Your data is only readable by you, and deleting it removes everything. ${links.cloud}`
    },
    safe: {
        title: "Can I get banned for using RustCord?",
        text: "Client mods are against Discord's Terms of Service, but Discord doesn't go after people just for using one. What gets accounts banned is automation: self-bots, spam, mass actions. Keep risky plugins (like DiscordMCP's risk mode) for things you'd do by hand anyway."
    }
};

const getPlugins = cached(() => fetchJson(links.pluginsJson), 30 * 60_000);
const getStats = cached(() => fetchJson(`${links.cloud}/v1/stats`), 5 * 60_000);
const getBadges = cached(() => fetchJson(`${links.cloud}/v1/badges`), 2 * 60_000);
const getReleases = cached(async () => {
    const api = "https://api.github.com/repos/BallisticOK/RustCord/releases";
    const [client, installer] = await Promise.all([fetchJson(`${api}/tags/devbuild`), fetchJson(`${api}/latest`)]);
    return { client, installer };
}, 5 * 60_000);

export const commands = [
    {
        data: new SlashCommandBuilder().setName("help").setDescription("What this bot can do, and useful links"),
        async execute(i) {
            const e = embed()
                .setTitle(`${config.emoji.rustcord} RustCord bot`)
                .setDescription([
                    "**Everyone**",
                    "`/download` get RustCord · `/faq` quick answers · `/plugin` look up a plugin",
                    "`/latest` newest builds · `/stats` how many people use RustCord · `/badges` someone's RustCord badges",
                    "`/pings` choose which announcements ping you · `/solved` close your help post",
                    "",
                    "**Staff**",
                    "`/warn` `/warnings` `/clearwarnings` `/purge` `/slowmode`",
                    "",
                    `Stuck? Open a post in <#${channels.help}>.`
                ].join("\n"));
            await i.reply({ embeds: [e], components: [linkButtons(["Website", links.site], ["Docs", links.docs], ["GitHub", links.github])], flags: MessageFlags.Ephemeral });
        }
    },
    {
        data: new SlashCommandBuilder().setName("download").setDescription("Get the RustCord installer"),
        async execute(i) {
            const e = embed()
                .setTitle("Download RustCord")
                .setDescription("Windows, macOS and Linux. Open the installer, pick your Discord, press **Install**.\nUsing Vencord? Press **Swap for RustCord** and your setup comes with you.");
            await i.reply({ embeds: [e], components: [linkButtons(["Download", links.download], ["All releases", `${links.github}/releases`])] });
        }
    },
    {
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
    },
    {
        data: new SlashCommandBuilder()
            .setName("plugin")
            .setDescription("Look up a RustCord plugin")
            .addStringOption(o => o.setName("name").setDescription("Plugin name").setRequired(true).setAutocomplete(true)),
        async autocomplete(i) {
            const q = i.options.getFocused().toLowerCase();
            const plugins = (await getPlugins().catch(() => [])).filter(p => !p.required && !p.name.endsWith("API"));
            const hits = plugins
                .filter(p => p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q))
                .sort((a, b) => Number(!a.name.toLowerCase().startsWith(q)) - Number(!b.name.toLowerCase().startsWith(q)))
                .slice(0, 25);
            await i.respond(hits.map(p => ({ name: clip(`${p.name} · ${p.description}`, 100), value: p.name })));
        },
        async execute(i) {
            const name = i.options.getString("name", true);
            const plugins = await getPlugins();
            const p = plugins.find(p => p.name.toLowerCase() === name.toLowerCase());
            if (!p) return i.reply({ content: `No plugin called **${clip(name, 80)}**. Browse them all at ${links.plugins}`, flags: MessageFlags.Ephemeral });
            const flags = [
                p.required && "always on",
                p.enabledByDefault && "on by default",
                p.hasCommands && "has slash commands",
                p.target && `${p.target} only`
            ].filter(Boolean);
            const e = embed()
                .setTitle(p.name)
                .setURL(`${links.plugins}/${encodeURIComponent(p.name)}`)
                .setDescription(p.description)
                .addFields({ name: "By", value: clip(p.authors.map(a => a.name).join(", ") || "Unknown", 1024), inline: true });
            if (flags.length) e.addFields({ name: "Notes", value: flags.join(" · "), inline: true });
            e.setFooter({ text: "Turn it on in Settings → RustCord → Plugins" });
            await i.reply({ embeds: [e] });
        }
    },
    {
        data: new SlashCommandBuilder().setName("latest").setDescription("The newest RustCord and installer builds"),
        async execute(i) {
            await i.deferReply();
            const { client, installer } = await getReleases();
            const e = embed()
                .setTitle("Latest builds")
                .addFields(
                    { name: "RustCord", value: `[${client.name}](${client.html_url})\n${ts(client.published_at || client.created_at)}`, inline: true },
                    { name: "Installer", value: `[${installer.name}](${installer.html_url})\n${ts(installer.published_at)}`, inline: true }
                )
                .setFooter({ text: "RustCord updates itself; the installer only matters for new installs" });
            await i.editReply({ embeds: [e], components: [linkButtons(["Download", links.download])] });
        }
    },
    {
        data: new SlashCommandBuilder().setName("stats").setDescription("How many people use RustCord, and the most popular plugins"),
        async execute(i) {
            await i.deferReply();
            const [stats, badges] = await Promise.all([getStats(), getBadges().catch(() => ({ rustcord: [] }))]);
            const top = stats.plugins.slice(0, 10).map((p, n) => `\`${String(n + 1).padStart(2)}\` **${p.name}** · ${p.users}`).join("\n") || "No data yet";
            const e = embed()
                .setTitle("RustCord stats")
                .addFields(
                    { name: "Active installs", value: `${stats.activeInstalls}`, inline: true },
                    { name: "Showing the badge", value: `${badges.rustcord?.length ?? 0}`, inline: true },
                    { name: "Top plugins", value: top }
                )
                .setFooter({ text: `Opt-in and anonymous · last ${stats.windowDays} days` })
                .setURL(`${links.site}/stats`);
            await i.editReply({ embeds: [e] });
        }
    },
    {
        data: new SlashCommandBuilder()
            .setName("badges")
            .setDescription("Show someone's RustCord badges")
            .addUserOption(o => o.setName("user").setDescription("Who? Leave empty for yourself")),
        async execute(i) {
            const user = i.options.getUser("user") ?? i.user;
            const badges = await getBadges();
            const list = [];
            if (user.id === config.ownerId) list.push("**RustCord Contributor** (made RustCord)");
            if (badges.rustcord?.includes(user.id)) list.push("**RustCord User**");
            if (badges.vencord?.includes(user.id)) list.push("**Switched from Vencord**");
            const e = embed()
                .setAuthor({ name: user.username, iconURL: user.displayAvatarURL() })
                .setDescription(list.length
                    ? list.map(b => `${config.emoji.badge} ${b}`).join("\n")
                    : "No RustCord badges yet. Sign in to Cloud in **Settings → RustCord → Cloud** to get the RustCord User badge.");
            await i.reply({ embeds: [e], allowedMentions: { parse: [] } });
        }
    }
];
