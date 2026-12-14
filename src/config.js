// Ids of the RustCord Discord server. These are not secrets.
// The bot token comes from the DISCORD_TOKEN environment variable only.

export const config = {
    guildId: process.env.GUILD_ID || "1581896064607191112",
    ownerId: "1095331935787679795",

    // Given to everyone who joins. Created on start if it doesn't exist yet.
    memberRoleName: "Member",
    memberRoleColor: 0xc4b5fd,

    // Accounts younger than this get flagged in the join log
    newAccountDays: 7,

    channels: {
        welcome: "1581897168917233714",
        rules: "1581897170502549706",
        faq: "1581897172121817098",
        general: "1581897175863001209",
        updates: "1581897208389968033",
        help: "1581897210080133180",
        bugs: "1581897213209088030",
        pluginShowcase: "1581897214840803338",
        themeShowcase: "1581897216694554746",
        requests: "1581897218397437995",
        pluginDev: "1581897191029739531",
        modLog: "1581897200399814776",
        pluginReview: "1581897201984995439"
    },

    roles: {
        owner: "1581897145022160976",
        mod: "1581897147648053332",
        reviewer: "1581897151301292063",
        pluginDev: "1581897153108774973",
        themeMaker: "1581897154811920454",
        contributor: "1581897156577460284",
        updatePings: "1581897158158974976",
        announcementPings: "1581897159823986770"
    },

    emoji: {
        rustcord: "<:rustcord:1581897134335332364>",
        badge: "<:rcbadge:1581897136772096035>"
    },

    // Brand purple
    color: 0x8b5cf6,

    // How often the bot's status changes, in ms
    presenceInterval: 45_000,

    links: {
        site: "https://rustcord.site",
        download: "https://rustcord.site/download",
        plugins: "https://rustcord.site/plugins",
        store: "https://rustcord.site/store",
        docs: "https://rustcord.site/docs",
        support: "https://rustcord.site/support",
        cloud: "https://cloud.rustcord.site",
        github: "https://github.com/BallisticOK/RustCord",
        invite: "https://discord.gg/XWh8M3VHC2",
        pluginsJson: "https://github.com/BallisticOK/RustCord/releases/download/devbuild/plugins.json"
    }
};
