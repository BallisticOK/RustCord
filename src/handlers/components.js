// Buttons and select menus. A component's customId is "<prefix>:<args>", and the handler in
// src/components/<prefix>.js gets the args split on ":".

import { Collection, MessageFlags } from "discord.js";

import { createLogger } from "../lib/logger.js";
import { loadModules } from "./loader.js";

const log = createLogger("components");
const handlers = new Collection();

export async function loadComponents() {
    for (const handler of await loadModules("components")) {
        if (!handler.prefix || typeof handler.execute !== "function") throw new Error(`${handler.file} needs prefix and execute()`);
        handlers.set(handler.prefix, handler);
    }
    log.info(`Loaded ${handlers.size} component handlers`);
}

export async function handleComponent(interaction) {
    const [prefix, ...args] = interaction.customId.split(":");
    const handler = handlers.get(prefix);
    if (!handler) return;
    try {
        await handler.execute(interaction, args);
    } catch (err) {
        log.error(`component ${interaction.customId}:`, err);
        if (!interaction.replied && !interaction.deferred) {
            await interaction.reply({ content: "That didn't work. Try again in a bit.", flags: MessageFlags.Ephemeral }).catch(() => { });
        }
    }
}
