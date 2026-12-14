// Loads src/events/*.js. Each exports { name, once?, execute(...args) }.

import { createLogger } from "../lib/logger.js";
import { loadModules } from "./loader.js";

const log = createLogger("events");

export async function loadEvents(client) {
    const events = await loadModules("events");
    for (const event of events) {
        if (!event.name || typeof event.execute !== "function") throw new Error(`${event.file} needs name and execute()`);
        const run = (...args) => Promise.resolve(event.execute(...args, client)).catch(err => log.error(`${event.name}:`, err));
        if (event.once) client.once(event.name, run);
        else client.on(event.name, run);
    }
    log.info(`Listening to ${events.length} events`);
}
