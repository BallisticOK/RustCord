// RustCord bot: entry point. Loads commands, buttons and events, then logs in.

import { Client, GatewayIntentBits, Partials } from "discord.js";

import { loadCommands } from "./handlers/commands.js";
import { loadComponents } from "./handlers/components.js";
import { loadEvents } from "./handlers/events.js";
import { createLogger } from "./lib/logger.js";

const log = createLogger("main");
const token = process.env.DISCORD_TOKEN;

if (!token) {
    log.warn("DISCORD_TOKEN isn't set, so the bot is staying offline. Add BOT_TOKEN to the stack's .env and redeploy.");
    setInterval(() => { }, 1 << 30);
    await new Promise(() => { });
}

const BASE_INTENTS = [GatewayIntentBits.Guilds, GatewayIntentBits.GuildModeration];

function makeClient(withMembers) {
    const client = new Client({
        intents: withMembers ? [...BASE_INTENTS, GatewayIntentBits.GuildMembers] : BASE_INTENTS,
        partials: [Partials.GuildMember]
    });
    client.withMembers = withMembers;
    return client;
}

await loadCommands();
await loadComponents();

async function start(withMembers) {
    const client = makeClient(withMembers);
    await loadEvents(client);
    try {
        await client.login(token);
        return client;
    } catch (err) {
        await client.destroy().catch(() => { });
        if (withMembers && /disallowed intents/i.test(err.message)) {
            log.warn("The Server Members Intent is off in the Developer Portal. Starting without it: no auto roles or welcomes until it's turned on.");
            return start(false);
        }
        throw err;
    }
}

const client = await start(true);

for (const signal of ["SIGINT", "SIGTERM"]) {
    process.on(signal, async () => {
        log.info(`Got ${signal}, logging out`);
        await client.destroy().catch(() => { });
        process.exit(0);
    });
}
process.on("unhandledRejection", err => log.error("Unhandled:", err));
