import { config } from "../config.js";

const { links, channels } = config;

export const FAQ = {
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
        text: `Turn on **Plugin Dev Mode** in the Plugins tab, press **Open plugins folder**, and drop a \`YourPlugin.plugin.js\` file in it. The guide is at ${links.docs}. Share it in the store at ${links.store}/submit.`
    },
    store: {
        title: "How does the store work?",
        text: `Open **Settings → RustCord → Store** in Discord to install community plugins and themes. Everything in it was reviewed and signed first, and plugins run in a sandbox that can only do what you allow. Browse it at ${links.store}.`
    },
    themes: {
        title: "How do I add a theme?",
        text: "Install one from the Store tab, or open **Settings → RustCord → Themes**, press **Open themes folder** and put the `.css` file in it."
    },
    cloud: {
        title: "What is RustCord Cloud?",
        text: `Cloud keeps your settings, a full backup and your message drafts in sync across computers. Sign in with Discord in **Settings → RustCord → Cloud**. Deleting your Cloud data removes everything. ${links.cloud}`
    },
    safe: {
        title: "Can I get banned for using RustCord?",
        text: "Client mods are against Discord's Terms of Service, but Discord doesn't go after people just for using one. What gets accounts banned is automation: self-bots, spam, mass actions. Keep risky plugins (like DiscordMCP's risk mode) for things you'd do by hand anyway."
    }
};
