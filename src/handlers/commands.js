// Loads slash commands from src/commands/<category>/<name>.js, registers them, and runs them
// with per-user cooldowns and friendly error replies.

import { Collection, MessageFlags } from "discord.js";

import { config } from "../config.js";
import { createLogger } from "../lib/logger.js";
import { loadModules } from "./loader.js";

const log = createLogger("commands");

/** @type {Collection<string, any>} */
export const commands = new Collection();
const cooldowns = new Collection();

export async function loadCommands() {
    for (const cmd of await loadModules("commands")) {
        const name = cmd.data?.name;
        if (!name || typeof cmd.execute !== "function") throw new Error(`${cmd.file} needs data and execute()`);
        if (commands.has(name)) throw new Error(`Two commands are called /${name}`);
        cmd.category = cmd.file.split("/")[1];
        commands.set(name, cmd);
    }
    log.info(`Loaded ${commands.size} commands`);
    return commands;
}

export async function registerCommands(client) {
    const guild = await client.guilds.fetch(config.guildId);
    await guild.commands.set(commands.map(c => c.data.toJSON()));
    log.info(`Registered ${commands.size} slash commands in ${guild.name}`);
}

function onCooldown(cmd, userId) {
    const seconds = cmd.cooldown ?? 3;
    if (!seconds) return 0;
    const now = Date.now();
    const times = cooldowns.ensure(cmd.data.name, () => new Collection());
    const until = times.get(userId) ?? 0;
    if (until > now) return Math.ceil((until - now) / 1000);
    times.set(userId, now + seconds * 1000);
    setTimeout(() => times.delete(userId), seconds * 1000);
    return 0;
}

export async function handleCommand(interaction) {
    const cmd = commands.get(interaction.commandName);
    if (!cmd) return;

    if (interaction.isAutocomplete()) {
        await cmd.autocomplete?.(interaction).catch(err => log.error(`/${cmd.data.name} autocomplete:`, err.message));
        return;
    }

    const wait = onCooldown(cmd, interaction.user.id);
    if (wait) {
        return interaction.reply({ content: `Slow down a little! Try \`/${cmd.data.name}\` again in ${wait}s.`, flags: MessageFlags.Ephemeral });
    }

    try {
        await cmd.execute(interaction);
    } catch (err) {
        log.error(`/${cmd.data.name} by ${interaction.user.tag}:`, err);
        const reply = { content: "Something went wrong running that. Try again in a bit.", flags: MessageFlags.Ephemeral };
        await (interaction.deferred || interaction.replied ? interaction.editReply(reply) : interaction.reply(reply)).catch(() => { });
    }
}
