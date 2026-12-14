// CI check: every module loads, and every command, button and event is well formed

import { commands, loadCommands } from "../src/handlers/commands.js";
import { loadModules } from "../src/handlers/loader.js";


await loadCommands();
const names = new Set();
for (const cmd of commands.values()) {
    const json = cmd.data.toJSON();
    if (names.has(json.name)) throw new Error(`Duplicate command /${json.name}`);
    names.add(json.name);
    if (typeof cmd.execute !== "function") throw new Error(`/${json.name} has no execute()`);
}

const events = await loadModules("events");
for (const e of events) if (!e.name || typeof e.execute !== "function") throw new Error(`${e.file} is not a valid event`);

const components = await loadModules("components");
for (const c of components) if (!c.prefix || typeof c.execute !== "function") throw new Error(`${c.file} is not a valid component`);

console.log(`OK: ${commands.size} commands, ${events.length} events, ${components.length} components`);
process.exit(0);
